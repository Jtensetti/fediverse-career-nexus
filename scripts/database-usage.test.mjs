// Edge functions use an untyped database client, so a misspelled or missing column only fails in
// production. This compares every literal table, column and function name with the generated types.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';

const parse = (name, text) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
const literal = node => node && ts.isStringLiteralLike(node) ? node.text : undefined;
const keyOf = member => member.name && (literal(member.name) ?? member.name.getText());

/** { relations: table -> columns, functions: name -> argument names (null when overloaded) } */
function readSchema() {
  const relations = new Map(), functions = new Map();
  const member = (type, name) => type.members?.find(item => keyOf(item) === name)?.type;
  const source = parse('types.ts', readFileSync('src/integrations/supabase/types.ts', 'utf8'));
  const database = source.statements.find(node => ts.isTypeAliasDeclaration(node) && node.name.text === 'Database').type;
  const schema = member(database, 'public');
  for (const kind of ['Tables', 'Views']) {
    for (const relation of member(schema, kind).members) relations.set(keyOf(relation), new Set(member(relation.type, 'Row').members.map(keyOf)));
  }
  for (const fn of member(schema, 'Functions').members) {
    const args = ts.isTypeLiteralNode(fn.type) ? member(fn.type, 'Args') : null;
    functions.set(keyOf(fn), args && ts.isTypeLiteralNode(args) ? new Set(args.members.map(keyOf)) : null);
  }
  return { relations, functions };
}

/** Top-level column names of a PostgREST select list; embedded relations are left out. */
function selectColumns(list) {
  let depth = 0, current = '';
  const parts = [];
  for (const char of list + ',') {
    if (char === ',' && !depth) { parts.push(current.trim()); current = ''; continue; }
    if (char === '(') depth++;
    if (char === ')') depth--;
    current += char;
  }
  return parts.filter(part => part && part !== '*' && !part.includes('('))
    .map(part => part.split(':').filter((_, index, all) => all[index + 1] !== '' && all[index - 1] !== '').at(-1) || part)
    .map(part => part.split('->')[0].split('::')[0].trim());
}

const WRITES = new Set(['insert', 'upsert', 'update']);
const FILTERS = new Set(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in', 'contains', 'overlaps', 'not', 'order']);
// Created by the mobile push migration, which is activated separately (docs/mobile-push-activation.md).
const SEPARATELY_ACTIVATED = new Set(['mobile_push_devices', 'mobile_push_deliveries', 'mobile_push_eligible', 'register_mobile_push', 'claim_mobile_push']);

function problems(name, text, schema) {
  const found = [], source = parse(name, text);
  const report = (node, message) => found.push(`${name}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${message}`);
  const objects = node => !node ? [] : ts.isObjectLiteralExpression(node) ? [node]
    : ts.isArrayLiteralExpression(node) ? node.elements.flatMap(objects)
    : ts.isConditionalExpression(node) ? [...objects(node.whenTrue), ...objects(node.whenFalse)] : [];
  const keys = object => object.properties.filter(item => item.name && !ts.isComputedPropertyName(item.name)).map(item => [item, keyOf(item)]);
  const visit = node => {
    ts.forEachChild(node, visit);
    if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return;
    const method = node.expression.name.text, target = literal(node.arguments[0]);
    if (target === undefined || SEPARATELY_ACTIVATED.has(target)) return;
    if (method === 'rpc') {
      if (!schema.functions.has(target)) return report(node, `unknown database function ${target}`);
      const allowed = schema.functions.get(target);
      if (allowed) for (const [item, key] of objects(node.arguments[1]).flatMap(keys)) if (!allowed.has(key)) report(item, `${target} has no argument ${key}`);
      return;
    }
    if (method !== 'from' || /\.storage$|^Array$|^Buffer$|^Object$/.test(node.expression.expression.getText())) return;
    const columns = schema.relations.get(target);
    if (!columns) return report(node, `unknown table or view ${target}`);
    const need = (at, column) => { if (!columns.has(column)) report(at, `${target} has no column ${column}`); };
    for (let call = node; ts.isPropertyAccessExpression(call.parent) && ts.isCallExpression(call.parent.parent); call = call.parent.parent) {
      const { arguments: args } = call.parent.parent, step = call.parent.name.text, first = literal(args[0]);
      if (step === 'select' && first !== undefined) selectColumns(first).forEach(column => need(args[0], column));
      if (WRITES.has(step)) for (const [item, key] of objects(args[0]).flatMap(keys)) need(item, key);
      if (FILTERS.has(step) && first !== undefined && !first.includes('.')) need(args[0], first.split('->')[0]);
    }
  };
  visit(source);
  return found;
}

const files = directory => readdirSync(directory, { recursive: true }).filter(file => /\.tsx?$/.test(file)).map(file => `${directory}/${file}`);
const schema = readSchema();

test('edge functions and frontend only use tables, columns and functions that the database has', () => {
  const found = [...files('supabase/functions'), ...files('src').filter(file => !file.endsWith('integrations/supabase/types.ts'))]
    .flatMap(file => problems(file, readFileSync(file, 'utf8'), schema));
  assert.deepEqual(found, []);
});

test('the database check notices a missing table, column, filter, function and argument', () => {
  const wrong = [
    "db.from('remote_actors_cache').select('actor_url, fetched_at')",
    "db.from('remote_actors_cache').upsert({ actor_url: a, fetched_at: b })",
    "db.from('remote_actors_cache').delete().lt('fetched_at', a)",
    "db.from('federation_metrics_by_host').select('*')",
    "db.rpc('version')", "db.rpc('is_admin', { user: a })",
  ];
  for (const code of wrong) assert.equal(problems('sample.ts', code, schema).length, 1, code);
  const right = [
    "db.from('remote_actors_cache').select('url:actor_url, actor_data->>name, actors!inner(id,x)').order('created_at')",
    "db.rpc('is_admin', { _user_id: a })", "db.storage.from('avatars').remove([a])", "Array.from('text')",
  ];
  for (const code of right) assert.deepEqual(problems('sample.ts', code, schema), [], code);
});
