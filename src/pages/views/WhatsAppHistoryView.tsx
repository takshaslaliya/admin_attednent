import { MessageHistory } from '../../components/MessageHistory';

export const WhatsAppHistoryView = () =>
  <div style={{ padding: 'clamp(12px, 3vw, 32px)', maxWidth: '1280px' }} className="animate-fade-in">
    <MessageHistory latest={null}/>
  </div>;
