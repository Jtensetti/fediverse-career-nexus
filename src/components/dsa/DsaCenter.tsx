import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import DsaCases from "./DsaCases";
import DsaOrders from "./DsaOrders";
import DsaStats from "./DsaStats";
import { useTr } from "./lang";

export default function DsaCenter({ isAdmin }: { isAdmin: boolean }) {
  const tr = useTr();
  return <Tabs defaultValue="cases" className="space-y-6">
    <TabsList className="h-auto flex-wrap">
      <TabsTrigger value="cases">{tr("Ärenden", "Cases")}</TabsTrigger>
      {isAdmin && <TabsTrigger value="orders">{tr("Myndighetsbeslut", "Authority orders")}</TabsTrigger>}
      <TabsTrigger value="stats">{tr("Statistik", "Statistics")}</TabsTrigger>
    </TabsList>
    <TabsContent value="cases"><DsaCases isAdmin={isAdmin} /></TabsContent>
    {isAdmin && <TabsContent value="orders"><DsaOrders /></TabsContent>}
    <TabsContent value="stats"><DsaStats /></TabsContent>
  </Tabs>;
}
