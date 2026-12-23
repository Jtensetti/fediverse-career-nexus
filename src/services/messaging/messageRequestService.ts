import { hasRecordId } from "@/lib/records";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

import { tx } from "@/i18n/tx";
export interface MessageRequest {
  id: string;
  sender_id: string;
  recipient_id: string;
  preview_text: string | null;
  intro_template: string | null;
  status: 'pending' | 'accepted' | 'declined' | 'ignored';
  created_at: string | null;
  responded_at: string | null;
  sender?: {
    id: string;
    username: string | null;
    fullname: string | null;
    avatar_url: string | null;
    headline: string | null;
  };
  recipient?: {
    id: string;
    username: string | null;
    fullname: string | null;
    avatar_url: string | null;
  };
}

// Get pending message requests (received)
export async function getReceivedMessageRequests(): Promise<MessageRequest[]> {
  try {
    const { data: session } = await supabase.auth.getSession();
    if (!session.session?.user) return [];

    const { data, error } = await supabase
      .from('message_requests')
      .select('*')
      .eq('recipient_id', session.session.user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Get sender profiles
    const senderIds = (data || []).map(r => r.sender_id);
    if (senderIds.length === 0) return [];

    const { data: profiles } = await supabase
      .from('public_profiles')
      .select('id, username, fullname, avatar_url, headline')
      .in('id', senderIds);

    const profileMap = new Map((profiles || []).filter(hasRecordId).map(p => [p.id, p]));

    return (data || []).map(request => ({
      ...request,
      status: request.status as MessageRequest['status'],
      sender: profileMap.get(request.sender_id)
    }));
  } catch (error) {
    console.error('Error fetching message requests:', error);
    return [];
  }
}

// Accept a message request
export async function acceptMessageRequest(requestId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('message_requests')
      .update({
        status: 'accepted',
        responded_at: new Date().toISOString()
      })
      .eq('id', requestId);

    if (error) throw error;
    toast.success(tx("ui.messageRequestService.forfraganAccepteradNiKan"));
    return true;
  } catch (error) {
    console.error('Error accepting request:', error);
    toast.error(tx("ui.messageRequestService.kundeInteAccepteraForfragan"));
    return false;
  }
}

// Decline a message request
export async function declineMessageRequest(requestId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('message_requests')
      .update({
        status: 'declined',
        responded_at: new Date().toISOString()
      })
      .eq('id', requestId);

    if (error) throw error;
    toast.success(tx("ui.messageRequestService.forfraganAvvisad"));
    return true;
  } catch (error) {
    console.error('Error declining request:', error);
    toast.error(tx("ui.messageRequestService.kundeInteAvvisaForfragan"));
    return false;
  }
}
