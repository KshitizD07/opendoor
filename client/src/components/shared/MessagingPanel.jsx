import { useCallback, useEffect, useState } from 'react';
import { MessageSquare, Plus, RefreshCw, Send } from 'lucide-react';
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Input, { Select } from '@/components/ui/Input';
import EmptyState from '@/components/ui/EmptyState';
import { useToast } from '@/context/ToastContext';
import useSocket from '@/hooks/useSocket';
import { api } from '@/lib/api';
import { API, SOCKET_EVENTS } from '@/lib/constants';

const DEMO_CONVERSATIONS = [
  {
    id: 'demo-conv-1',
    subjectType: 'general',
    otherPartyName: 'Dr. Sunita Sharma (Warden)',
    lastMessagePreview: 'Desk verification hours are 10:00–17:00 IST at Nilgiri Wing B.',
    unreadCount: 0,
    lastMessageAt: new Date(Date.now() - 3600_000).toISOString(),
  },
];

const DEMO_MESSAGES = {
  'demo-conv-1': [
    {
      id: 'dm-1',
      senderName: 'Aarav Mehta',
      senderRole: 'student',
      body: 'Hello Ma’am, what documents should I bring for bed check-in verification?',
      sentAt: new Date(Date.now() - 5400_000).toISOString(),
    },
    {
      id: 'dm-2',
      senderName: 'Dr. Sunita Sharma',
      senderRole: 'warden',
      body: 'Desk verification hours are 10:00–17:00 IST at Nilgiri Wing B. Bring your University ID and fee receipt.',
      sentAt: new Date(Date.now() - 3600_000).toISOString(),
    },
  ],
};

/**
 * Shared in-app messaging panel wired to /api/v1/conversations for Students & Wardens.
 */
export default function MessagingPanel({
  user,
  studentsList = [],
  title = 'Warden Messaging Desk',
  description = 'Direct threads for GatePass extensions, fine disputes, and hostel queries.',
}) {
  const { addToast } = useToast();
  const isLive = Boolean(user && !user.isDemo);

  const [conversations, setConversations] = useState(isLive ? [] : DEMO_CONVERSATIONS);
  const [selectedId, setSelectedId] = useState(isLive ? null : DEMO_CONVERSATIONS[0].id);
  const [messages, setMessages] = useState(isLive ? [] : DEMO_MESSAGES['demo-conv-1']);
  const [replyBody, setReplyBody] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const [showNewForm, setShowNewForm] = useState(false);
  const [newSubjectType, setNewSubjectType] = useState('general');
  const [newStudentId, setNewStudentId] = useState('');
  const [newInitialMessage, setNewInitialMessage] = useState('');

  const loadConversations = useCallback(async () => {
    if (!isLive) return;
    setLoading(true);
    try {
      const res = await api.get(API.CONVERSATIONS.BASE);
      const list = res?.data?.conversations ?? [];
      setConversations(list);
      setSelectedId((prev) => (prev && list.some((c) => c.id === prev) ? prev : list[0]?.id ?? null));
    } catch {
      // Keep current list cleanly
    } finally {
      setLoading(false);
    }
  }, [isLive]);

  const loadMessages = useCallback(
    async (convId) => {
      if (!convId) {
        setMessages([]);
        return;
      }
      if (!isLive) {
        setMessages(DEMO_MESSAGES[convId] ?? []);
        return;
      }
      try {
        const res = await api.get(API.CONVERSATIONS.MESSAGES(convId));
        setMessages(res?.data?.messages ?? []);
      } catch (err) {
        addToast(err.message || 'Could not load messages.', 'error');
      }
    },
    [isLive, addToast]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    loadMessages(selectedId);
  }, [selectedId, loadMessages]);

  const handleNotificationRefresh = useCallback(
    (payload) => {
      if (payload?.type === 'message.new') {
        loadConversations();
        if (payload?.data?.conversationId === selectedId) {
          loadMessages(selectedId);
        }
      }
    },
    [loadConversations, loadMessages, selectedId]
  );

  useSocket(SOCKET_EVENTS.NOTIFICATION_NEW, handleNotificationRefresh);

  const handleCreateConversation = async (e) => {
    e.preventDefault();
    if (!newInitialMessage.trim()) {
      addToast('Enter an opening message.', 'warning');
      return;
    }

    if (!isLive) {
      const id = `demo-conv-${Date.now()}`;
      const newConv = {
        id,
        subjectType: newSubjectType,
        otherPartyName: user?.role === 'warden' ? 'Student Resident' : 'Dr. Sunita Sharma (Warden)',
        lastMessagePreview: newInitialMessage.trim(),
        unreadCount: 0,
        lastMessageAt: new Date().toISOString(),
      };
      DEMO_MESSAGES[id] = [
        {
          id: `dm-${Date.now()}`,
          senderName: user?.fullName ?? 'You',
          senderRole: user?.role ?? 'student',
          body: newInitialMessage.trim(),
          sentAt: new Date().toISOString(),
        },
      ];
      setConversations((prev) => [newConv, ...prev]);
      setSelectedId(id);
      setNewInitialMessage('');
      setShowNewForm(false);
      addToast('Conversation started (preview).', 'success');
      return;
    }

    setSending(true);
    try {
      const payload = {
        subjectType: newSubjectType,
        initialMessage: newInitialMessage.trim(),
        ...(user?.role === 'warden' && newStudentId ? { studentId: newStudentId } : {}),
      };
      const res = await api.post(API.CONVERSATIONS.BASE, payload);
      const created = res?.data?.conversation;
      setNewInitialMessage('');
      setShowNewForm(false);
      await loadConversations();
      if (created?.id) setSelectedId(created.id);
      addToast('Message thread created.', 'success');
    } catch (err) {
      addToast(err.message || 'Could not start conversation.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedId || !replyBody.trim()) return;

    if (!isLive) {
      const msg = {
        id: `dm-${Date.now()}`,
        senderName: user?.fullName ?? 'You',
        senderRole: user?.role ?? 'student',
        body: replyBody.trim(),
        sentAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, msg]);
      setReplyBody('');
      return;
    }

    setSending(true);
    try {
      await api.post(API.CONVERSATIONS.MESSAGES(selectedId), { body: replyBody.trim() });
      setReplyBody('');
      await Promise.all([loadMessages(selectedId), loadConversations()]);
    } catch (err) {
      addToast(err.message || 'Failed to send message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const activeConv = conversations.find((c) => c.id === selectedId) ?? null;

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MessageSquare size={17} color="var(--brand-primary)" aria-hidden="true" />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {isLive && (
            <Button size="xs" variant="secondary" onClick={loadConversations} loading={loading}>
              <RefreshCw size={12} aria-hidden="true" />
              Refresh
            </Button>
          )}
          <Button size="xs" variant="primary" onClick={() => setShowNewForm((s) => !s)}>
            <Plus size={12} aria-hidden="true" />
            New Thread
          </Button>
        </div>
      </CardHeader>

      <CardBody style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {showNewForm && (
          <form
            onSubmit={handleCreateConversation}
            style={{
              padding: 'var(--space-4)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-hairline)',
              backgroundColor: 'var(--bg-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 'var(--space-3)',
            }}
          >
            <div className="od-two-col">
              <Select
                label="Subject Category"
                value={newSubjectType}
                onChange={(e) => setNewSubjectType(e.target.value)}
              >
                <option value="general">General Residential Query</option>
                <option value="gatepass_extension">GatePass Extension</option>
                <option value="fine_dispute">Fine / Due Dispute</option>
              </Select>
              {user?.role === 'warden' && studentsList.length > 0 && (
                <Select
                  label="Student Recipient"
                  value={newStudentId}
                  onChange={(e) => setNewStudentId(e.target.value)}
                  required
                >
                  <option value="">Select student...</option>
                  {studentsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.rollNumber})
                    </option>
                  ))}
                </Select>
              )}
            </div>
            <Input
              label="Message"
              value={newInitialMessage}
              onChange={(e) => setNewInitialMessage(e.target.value)}
              placeholder="Write your message..."
              required
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button type="button" size="xs" variant="secondary" onClick={() => setShowNewForm(false)}>
                Cancel
              </Button>
              <Button type="submit" size="xs" loading={sending}>
                <Send size={12} aria-hidden="true" />
                Start Conversation
              </Button>
            </div>
          </form>
        )}

        {conversations.length === 0 ? (
          <EmptyState
            icon={<MessageSquare size={24} />}
            title="No conversations yet"
            description="Start a new thread to message your hostel warden or resident."
          />
        ) : (
          <div className="od-dashboard-split">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                const label =
                  conv.otherPartyName ||
                  (user?.role === 'warden' ? conv.studentName : conv.wardenName) ||
                  conv.subjectType?.replace('_', ' ') ||
                  'Thread';
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      border: `1px solid ${isSelected ? 'var(--brand-primary)' : 'var(--border-hairline)'}`,
                      backgroundColor: isSelected ? 'var(--brand-primary-tint)' : 'var(--bg-surface)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <span style={{ fontWeight: 600, fontSize: 'var(--text-body-sm)' }}>{label}</span>
                      <Badge variant="neutral" size="sm">
                        {conv.subjectType?.replace('_', ' ') ?? 'general'}
                      </Badge>
                    </div>
                    {conv.lastMessagePreview && (
                      <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                        {conv.lastMessagePreview}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
                padding: 'var(--space-3)',
                backgroundColor: 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-3)',
                minHeight: '220px',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, maxHeight: '240px', overflowY: 'auto' }}>
                {messages.length === 0 ? (
                  <p style={{ fontSize: 'var(--text-body-sm)', color: 'var(--text-secondary)' }}>
                    {activeConv ? 'No messages in this thread yet.' : 'Select a conversation thread.'}
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId ? m.senderId === user?.id : m.senderRole === user?.role;
                    return (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: isMine ? 'flex-end' : 'flex-start',
                          maxWidth: '85%',
                          padding: '8px 12px',
                          borderRadius: 'var(--radius-sm)',
                          backgroundColor: isMine ? 'var(--brand-primary)' : 'var(--bg-surface)',
                          color: isMine ? 'var(--text-inverse)' : 'var(--text-primary)',
                          border: isMine ? 'none' : '1px solid var(--border-hairline)',
                        }}
                      >
                        <p style={{ fontSize: '11px', opacity: 0.78, marginBottom: '2px' }}>
                          {m.senderName || m.senderRole || 'Participant'} ·{' '}
                          {m.sentAt ? new Date(m.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </p>
                        <p style={{ fontSize: 'var(--text-body-sm)' }}>{m.body}</p>
                      </div>
                    );
                  })
                )}
              </div>

              {selectedId && (
                <form onSubmit={handleSendReply} style={{ display: 'flex', gap: '8px' }}>
                  <input
                    className="od-input"
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Type a reply..."
                    aria-label="Reply message"
                  />
                  <Button type="submit" size="sm" loading={sending}>
                    <Send size={13} aria-hidden="true" />
                    Send
                  </Button>
                </form>
              )}
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
