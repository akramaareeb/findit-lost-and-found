import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Bell, CheckCheck, MessageCircle, Package, Send, Sparkles, Trash2 } from 'lucide-react';
import api, { apiError, imageUrl } from '../services/api';
import { getSocket } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES } from '../constants/categories';
import ItemCard from '../components/items/ItemCard';
import {
  Avatar,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FieldError,
  PageHeader,
  Spinner,
} from '../components/common/ui';

function localDateValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
function storedDateValue(value) {
  if (!value) return localDateValue();
  return String(value).slice(0, 10);
}
function notifyNotificationsChanged() {
  window.dispatchEvent(new Event('findit:notifications-changed'));
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState({ reports: [], claims: [], notifications: 0, matches: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reports, claims, notifications] = await Promise.all([
        api.get('/items/my-reports'),
        api.get('/claims/my-claims'),
        api.get('/notifications', { params: { page: 1, limit: 1 } }),
      ]);
      const activeReports = reports.data.data.items.filter((item) => item.status === 'active');
      const matchResults = await Promise.all(
        activeReports.map((item) => api.get(`/matches/${item._id}`).catch(() => null)),
      );
      const matchMap = new Map();
      for (const result of matchResults) {
        for (const match of result?.data?.data?.matches || []) {
          const existing = matchMap.get(match.item._id);
          if (!existing || match.score > existing.score) matchMap.set(match.item._id, match);
        }
      }
      const matches = [...matchMap.values()].sort((a, b) => b.score - a.score).slice(0, 6);
      setData({
        reports: reports.data.data.items,
        claims: claims.data.data.claims,
        notifications: notifications.data.data.unreadCount,
        matches,
      });
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  const stats = [
    ['My reports', data.reports.length, '/my-reports'],
    ['Active reports', data.reports.filter((i) => i.status === 'active').length, '/my-reports'],
    ['My claims', data.claims.length, '/my-claims'],
    ['Unread notifications', data.notifications, '/notifications'],
  ];
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <Avatar user={user} size="h-14 w-14 text-lg" />
        <div>
          <p className="text-lg font-bold">{user.name}</p>
          <p className="text-sm text-stone-500">{user.email}</p>
        </div>
      </div>
      <PageHeader
        eyebrow="Dashboard"
        title={`Hello, ${user.name}`}
        description="Track reports, claims, matches and messages from one place."
        action={
          <div className="flex gap-3">
            <Link className="btn-primary" to="/report?type=lost">
              Report lost
            </Link>
            <Link className="btn-secondary" to="/report?type=found">
              Report found
            </Link>
          </div>
        }
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value, to]) => (
          <Link className="card" key={label} to={to}>
            <p className="text-sm text-stone-600">{label}</p>
            <p className="mt-2 text-4xl font-bold">{value}</p>
          </Link>
        ))}
      </div>
      <section className="mt-12">
        <PageHeader eyebrow="Smart matching" title="Possible matches" />
        {data.matches.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.matches.map((match) => (
              <ItemCard key={match.item._id} item={match.item} match={match} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No strong matches yet"
            message="When an opposite lost/found report looks similar, it will appear here."
          />
        )}
      </section>
      <section className="mt-12">
        <PageHeader
          eyebrow="Recent"
          title="Your latest reports"
          action={
            <Link className="btn-secondary" to="/my-reports">
              Manage reports
            </Link>
          }
        />
        {data.reports.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {data.reports.slice(0, 3).map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState title="No reports yet" message="Create your first lost or found report." />
        )}
      </section>
    </div>
  );
}

const itemSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters'),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  category: z.string().min(2, 'Choose a category'),
  type: z.enum(['lost', 'found']),
  locationLabel: z.string().min(2, 'Enter an approximate location'),
  city: z.string().optional(),
  state: z.string().optional(),
  country: z.string().optional(),
  dateLostOrFound: z.string().min(1, 'Choose the date lost or found'),
  tags: z.string().optional(),
});
export function ReportItemPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const { id } = useParams();
  const navigate = useNavigate();
  const [files, setFiles] = useState([]);
  const [removeImageIds, setRemoveImageIds] = useState([]);
  const [categories, setCategories] = useState(CATEGORIES);
  const [existing, setExisting] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));
  const [forbidden, setForbidden] = useState(false);
  const [filePreviews, setFilePreviews] = useState([]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      type: params.get('type') === 'found' ? 'found' : 'lost',
      category: 'Other',
      dateLostOrFound: localDateValue(),
    },
  });
  useEffect(() => {
    api
      .get('/categories')
      .then(({ data }) => setCategories(data.data.categories))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!id) return;
    api
      .get(`/items/${id}`)
      .then(({ data }) => {
        const item = data.data.item;
        const ownerId = item.createdBy?._id || item.createdBy;
        const canEdit =
          String(ownerId) === String(user._id) || ['admin', 'moderator'].includes(user.role);
        if (!canEdit) {
          setForbidden(true);
          return;
        }
        setExisting(item);
        setCategories((current) =>
          current.includes(item.category) ? current : [...current, item.category],
        );
        reset({
          title: item.title,
          description: item.description,
          category: item.category,
          type: item.type,
          locationLabel: item.location?.label || '',
          city: item.location?.city || '',
          state: item.location?.state || '',
          country: item.location?.country || '',
          dateLostOrFound: storedDateValue(item.dateLostOrFound),
          tags: (item.tags || []).join(', '),
        });
      })
      .catch((err) => setError(apiError(err)))
      .finally(() => setLoading(false));
  }, [id, reset, user._id, user.role]);
  async function onSubmit(values) {
    setError('');
    const remainingImages = (existing?.images || []).filter(
      (image) => !removeImageIds.includes(image.publicId),
    ).length;
    if (files.length + remainingImages > 5) {
      setError('Maximum 5 images allowed.');
      return;
    }
    const form = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (key === 'tags') form.append(key, value || '');
      else if (value) form.append(key, value);
    });
    files.forEach((file) => form.append('images', file));
    if (removeImageIds.length) form.append('removeImageIds', removeImageIds.join(','));
    try {
      const { data } = id ? await api.patch(`/items/${id}`, form) : await api.post('/items', form);
      navigate(`/items/${data.data.item._id}`);
    } catch (err) {
      setError(apiError(err));
    }
  }
  if (loading) return <Spinner />;
  if (forbidden) {
    return (
      <ErrorState
        message="You can only edit your own reports."
        onRetry={() => navigate(`/items/${id}`)}
      />
    );
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow={id ? 'Edit report' : 'New report'}
        title={id ? 'Update item report' : 'Report an item'}
        description="Do not publish private proof such as full ID numbers, OTPs or passwords."
      />
      <form className="card space-y-5" onSubmit={handleSubmit(onSubmit)}>
        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label">Report type</label>
            <select className="input" {...register('type')}>
              <option value="lost">Lost</option>
              <option value="found">Found</option>
            </select>
          </div>
          <div>
            <label className="label">Category</label>
            <select className="input" {...register('category')}>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label className="label">Title</label>
          <input className="input" placeholder="Black leather wallet" {...register('title')} />
          <FieldError error={errors.title} />
        </div>
        <div>
          <label className="label">Description</label>
          <textarea
            className="input"
            rows="5"
            placeholder="Colour, brand, visible marks and other safe details"
            {...register('description')}
          />
          <FieldError error={errors.description} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label className="label">Approximate location</label>
            <input
              className="input"
              placeholder="Railway station entrance"
              {...register('locationLabel')}
            />
            <FieldError error={errors.locationLabel} />
          </div>
          <div>
            <label className="label">City</label>
            <input className="input" {...register('city')} />
          </div>
          <div>
            <label className="label">State</label>
            <input className="input" {...register('state')} />
          </div>
          <div>
            <label className="label">Country</label>
            <input className="input" {...register('country')} />
          </div>
          <div>
            <label className="label">Date lost/found</label>
            <input
              className="input"
              type="date"
              max={localDateValue()}
              {...register('dateLostOrFound')}
            />
            <FieldError error={errors.dateLostOrFound} />
          </div>
          <div>
            <label className="label">Tags</label>
            <input className="input" placeholder="black, leather, cards" {...register('tags')} />
          </div>
        </div>
        {existing?.images?.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {existing.images.map((image) => {
              const markedForRemoval = removeImageIds.includes(image.publicId);
              return (
                <div key={image.publicId} className="relative">
                  <img
                    src={imageUrl(image.url)}
                    alt=""
                    className={`h-24 w-32 rounded-2xl object-cover ${markedForRemoval ? 'opacity-40 grayscale' : ''}`}
                  />
                  <button
                    type="button"
                    className="btn-secondary mt-2 w-full px-2 py-1 text-xs"
                    onClick={() =>
                      setRemoveImageIds((current) =>
                        markedForRemoval
                          ? current.filter((id) => id !== image.publicId)
                          : [...current, image.publicId],
                      )
                    }
                  >
                    {markedForRemoval ? 'Undo remove' : 'Remove photo'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <div>
          <label className="label">Photos (maximum 5, 5 MB each)</label>
          <input
            className="input"
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            multiple
            onChange={(e) => {
              const selected = [...e.target.files];
              const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
              const invalid = selected.find(
                (file) => !allowed.includes(file.type) || file.size > 5 * 1024 * 1024,
              );
              if (invalid) {
                setError('Each photo must be JPG, PNG, GIF or WebP and 5 MB or smaller.');
                e.target.value = '';
                return;
              }
              setError('');
              filePreviews.forEach((preview) => URL.revokeObjectURL(preview.url));
              setFiles(selected);
              setFilePreviews(
                selected.map((file) => ({ name: file.name, url: URL.createObjectURL(file) })),
              );
            }}
          />
          {filePreviews.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-3">
              {filePreviews.map((preview, index) => (
                <div key={`${preview.name}-${index}`} className="relative">
                  <img src={preview.url} alt="" className="h-24 w-32 rounded-2xl object-cover" />
                  <button
                    type="button"
                    className="btn-secondary mt-2 w-full px-2 py-1 text-xs"
                    onClick={() => {
                      URL.revokeObjectURL(preview.url);
                      setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
                      setFilePreviews((current) =>
                        current.filter((_, previewIndex) => previewIndex !== index),
                      );
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <button className="btn-primary w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : id ? 'Save changes' : 'Publish report'}
        </button>
      </form>
    </div>
  );
}

export function MyReportsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [matches, setMatches] = useState({});
  const [deleteItem, setDeleteItem] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/items/my-reports');
      setItems(data.data.items);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  async function changeStatus(item, status) {
    setError('');
    try {
      await api.patch(`/items/${item._id}/status`, { status });
      await load();
    } catch (err) {
      setError(apiError(err));
    }
  }
  async function showMatches(item) {
    setError('');
    try {
      const { data } = await api.get(`/matches/${item._id}`);
      setMatches((current) => ({ ...current, [item._id]: data.data.matches }));
    } catch (err) {
      setError(apiError(err));
    }
  }
  async function confirmDelete() {
    setBusy(true);
    try {
      await api.delete(`/items/${deleteItem._id}`);
      setDeleteItem(null);
      load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <Spinner />;
  return (
    <div>
      <PageHeader
        eyebrow="My reports"
        title="Manage your reports"
        action={
          <Link className="btn-primary" to="/report?type=lost">
            New report
          </Link>
        }
      />
      {error && <ErrorState message={error} onRetry={load} />}
      {!items.length ? (
        <EmptyState
          title="No reports yet"
          message="Create a lost or found report to start matching."
        />
      ) : (
        <div className="space-y-8">
          {items.map((item) => (
            <section key={item._id}>
              <div className="grid gap-5 lg:grid-cols-[380px_1fr]">
                <ItemCard item={item} />
                <div className="card h-fit">
                  <h2 className="text-xl font-bold">Actions</h2>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <Link className="btn-secondary" to={`/items/${item._id}/edit`}>
                      Edit
                    </Link>
                    <button className="btn-secondary" onClick={() => showMatches(item)}>
                      <Sparkles size={16} />
                      View matches
                    </button>
                    {item.status === 'active' && (
                      <button
                        className="btn-primary"
                        onClick={() =>
                          changeStatus(item, item.type === 'found' ? 'returned' : 'recovered')
                        }
                      >
                        Mark {item.type === 'found' ? 'returned' : 'recovered'}
                      </button>
                    )}
                    {item.status !== 'active' && (
                      <button
                        className="btn-secondary"
                        onClick={() => changeStatus(item, 'active')}
                      >
                        Reactivate
                      </button>
                    )}
                    <button className="btn-danger" onClick={() => setDeleteItem(item)}>
                      <Trash2 size={16} />
                      Delete
                    </button>
                  </div>
                  {matches[item._id] &&
                    (matches[item._id].length ? (
                      <div className="mt-6 grid gap-4 sm:grid-cols-2">
                        {matches[item._id].map((match) => (
                          <ItemCard key={match.item._id} item={match.item} match={match} />
                        ))}
                      </div>
                    ) : (
                      <p className="mt-5 text-stone-600">No strong matches found yet.</p>
                    ))}
                </div>
              </div>
            </section>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteItem)}
        title="Delete report?"
        message="This permanently deletes the report and its uploaded images."
        confirmLabel="Delete"
        busy={busy}
        onCancel={() => setDeleteItem(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export function MyClaimsPage() {
  const [tab, setTab] = useState('my');
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyClaim, setBusyClaim] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(tab === 'my' ? '/claims/my-claims' : '/claims/received');
      setClaims(data.data.claims);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [tab]);
  useEffect(() => {
    load();
  }, [load]);
  async function update(claim, status) {
    if (busyClaim) return;
    if (
      status === 'approved' &&
      !window.confirm('Approve this claim? The item will be marked returned/recovered.')
    ) {
      return;
    }
    setBusyClaim(claim._id);
    setError('');
    try {
      await api.patch(`/claims/${claim._id}/status`, { status });
      notifyNotificationsChanged();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusyClaim('');
    }
  }
  return (
    <div>
      <PageHeader
        eyebrow="Claims"
        title="Claim requests"
        description="Private proof is visible only to the claimant and item reporter."
      />
      <div className="mb-6 flex gap-3">
        <button
          className={tab === 'my' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setTab('my')}
        >
          My claims
        </button>
        <button
          className={tab === 'received' ? 'btn-primary' : 'btn-secondary'}
          onClick={() => setTab('received')}
        >
          Received claims
        </button>
      </div>
      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !claims.length ? (
        <EmptyState title="No claims here" message="Claim activity will appear in this section." />
      ) : (
        <div className="space-y-5">
          {claims.map((claim) => (
            <article className="card" key={claim._id}>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="text-xl font-bold">{claim.item?.title || 'Item'}</h2>
                  <p className="text-sm text-stone-600">
                    {tab === 'received'
                      ? `Claimant: ${claim.claimant?.name}`
                      : 'Your submitted claim'}{' '}
                    • {new Date(claim.createdAt).toLocaleString()}
                  </p>
                </div>
                <span className="badge bg-brand-50 text-brand-700">{claim.status}</span>
              </div>
              <p className="mt-4 text-stone-700">{claim.description}</p>
              <div className="mt-4 rounded-2xl bg-stone-50 p-4">
                <p className="text-sm font-semibold">Private proof</p>
                <p className="mt-1 text-stone-700">{claim.proofDetails}</p>
              </div>
              {claim.status === 'pending' && (
                <div className="mt-5 flex gap-3">
                  {tab === 'received' ? (
                    <>
                      <button
                        className="btn-primary"
                        disabled={Boolean(busyClaim)}
                        onClick={() => update(claim, 'approved')}
                      >
                        {busyClaim === claim._id ? 'Working...' : 'Approve'}
                      </button>
                      <button
                        className="btn-danger"
                        disabled={Boolean(busyClaim)}
                        onClick={() => update(claim, 'rejected')}
                      >
                        Reject
                      </button>
                    </>
                  ) : (
                    <button
                      className="btn-secondary"
                      disabled={Boolean(busyClaim)}
                      onClick={() => update(claim, 'cancelled')}
                    >
                      {busyClaim === claim._id ? 'Working...' : 'Cancel claim'}
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export function MessagesPage() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);
  const selectedIdRef = useRef(null);
  const requestSequence = useRef(0);

  const loadConversations = useCallback(async () => {
    setError('');
    try {
      const { data } = await api.get('/conversations');
      setConversations(data.data.conversations);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const appendMessage = useCallback((message) => {
    if (!message?._id) return;
    setMessages((current) =>
      current.some((entry) => entry._id === message._id) ? current : [...current, message],
    );
  }, []);

  useEffect(() => {
    const socket = getSocket();
    socket.connect();
    const onMessage = (message) => {
      const conversationId = String(message.conversation);
      const isSelected = conversationId === String(selectedIdRef.current);
      const isMine = String(message.sender?._id || message.sender) === String(user._id);
      if (isSelected) {
        appendMessage(message);
        if (!isMine) {
          api
            .get(`/conversations/${conversationId}/messages`, { params: { limit: 1 } })
            .then(() => {
              notifyNotificationsChanged();
              loadConversations();
            })
            .catch(() => {});
        }
      }
      setConversations((current) => {
        const existing = current.find((entry) => String(entry._id) === conversationId);
        if (!existing) {
          loadConversations();
          return current;
        }
        return current
          .map((entry) =>
            String(entry._id) === conversationId
              ? {
                  ...entry,
                  lastMessage: message,
                  lastMessageAt: message.createdAt,
                  unreadCount: isSelected || isMine ? 0 : (entry.unreadCount || 0) + 1,
                }
              : entry,
          )
          .sort((a, b) => new Date(b.lastMessageAt || b.updatedAt) - new Date(a.lastMessageAt || a.updatedAt));
      });
    };
    const onTyping = (event) => {
      if (String(event.conversationId) === String(selectedIdRef.current)) {
        setTyping(Boolean(event.isTyping));
      }
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
    };
  }, [appendMessage, loadConversations, user._id]);

  useEffect(() => {
    if (!selected) return undefined;
    const socket = getSocket();
    socket.connect();
    socket.emit('conversation:join', selected._id);
    return () => {
      socket.emit('typing', { conversationId: selected._id, isTyping: false });
      setTyping(false);
    };
  }, [selected]);

  async function openConversation(conversation) {
    const sequence = ++requestSequence.current;
    selectedIdRef.current = conversation._id;
    setSelected(conversation);
    setMessages([]);
    setHasMore(false);
    setNextCursor(null);
    setTyping(false);
    setLoadingMessages(true);
    setError('');
    try {
      const { data } = await api.get(`/conversations/${conversation._id}/messages`, {
        params: { limit: 50 },
      });
      if (sequence !== requestSequence.current) return;
      setMessages(data.data.messages);
      setHasMore(Boolean(data.data.pagination?.hasMore));
      setNextCursor(data.data.pagination?.nextCursor || null);
      setConversations((current) =>
        current.map((entry) =>
          entry._id === conversation._id ? { ...entry, unreadCount: 0 } : entry,
        ),
      );
      notifyNotificationsChanged();
      loadConversations();
    } catch (err) {
      if (sequence === requestSequence.current) setError(apiError(err));
    } finally {
      if (sequence === requestSequence.current) setLoadingMessages(false);
    }
  }

  async function loadOlder() {
    if (!selected || !nextCursor || loadingOlder) return;
    const conversationId = selected._id;
    setLoadingOlder(true);
    setError('');
    try {
      const { data } = await api.get(`/conversations/${conversationId}/messages`, {
        params: { limit: 50, before: nextCursor },
      });
      if (String(selectedIdRef.current) !== String(conversationId)) return;
      setMessages((current) => {
        const ids = new Set(current.map((message) => message._id));
        return [...data.data.messages.filter((message) => !ids.has(message._id)), ...current];
      });
      setHasMore(Boolean(data.data.pagination?.hasMore));
      setNextCursor(data.data.pagination?.nextCursor || null);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoadingOlder(false);
    }
  }

  async function sendViaRest(conversationId, value) {
    const { data } = await api.post(`/conversations/${conversationId}/messages`, {
      message: value,
    });
    if (String(selectedIdRef.current) === String(conversationId)) appendMessage(data.data.message);
    loadConversations();
  }

  async function send(event) {
    event.preventDefault();
    if (!selected || !text.trim() || sending) return;
    const conversationId = selected._id;
    const value = text.trim();
    setText('');
    setSending(true);
    setError('');
    const socket = getSocket();
    socket.emit('typing', { conversationId, isTyping: false });
    try {
      if (socket.connected) {
        const result = await new Promise((resolve) => {
          socket.emit('message:send', { conversationId, message: value }, resolve);
        });
        if (result?.success) {
          if (String(selectedIdRef.current) === String(conversationId)) {
            appendMessage(result.message);
          }
          loadConversations();
        } else {
          await sendViaRest(conversationId, value);
        }
      } else {
        await sendViaRest(conversationId, value);
      }
    } catch (err) {
      setError(apiError(err));
      setText(value);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <Spinner />;
  return (
    <div>
      <PageHeader
        eyebrow="Messages"
        title="Secure conversations"
        description="Chat only about item verification and safe handover."
      />
      {error && <p className="mb-5 rounded-2xl bg-red-50 p-3 text-red-700">{error}</p>}
      <div className="grid overflow-hidden rounded-3xl border bg-cream shadow-soft lg:grid-cols-[360px_1fr]">
        <aside className="border-b lg:border-b-0 lg:border-r">
          {!conversations.length ? (
            <p className="p-6 text-stone-600">
              No conversations yet. Message a reporter from an item page.
            </p>
          ) : (
            conversations.map((conversation) => {
              const other = conversation.participants.find(
                (participant) => String(participant._id) !== String(user._id),
              );
              return (
                <button
                  key={conversation._id}
                  onClick={() => openConversation(conversation)}
                  className={`block w-full border-b p-5 text-left hover:bg-stone-50 ${selected?._id === conversation._id ? 'bg-brand-50' : ''}`}
                >
                  <span className="flex justify-between gap-3">
                    <strong>{other?.name || 'FindIt user'}</strong>
                    {conversation.unreadCount > 0 && (
                      <span className="badge bg-red-600 text-white">
                        {conversation.unreadCount}
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block truncate text-sm text-stone-600">
                    {conversation.relatedItem?.title ||
                      conversation.lastMessage?.message ||
                      'Conversation'}
                  </span>
                </button>
              );
            })
          )}
        </aside>
        <section className="flex min-h-[560px] flex-col">
          {!selected ? (
            <div className="flex flex-1 items-center justify-center p-8 text-center text-stone-600">
              <div>
                <MessageCircle className="mx-auto" size={42} />
                <p className="mt-3">Select a conversation</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {hasMore && (
                  <div className="text-center">
                    <button className="btn-secondary" onClick={loadOlder} disabled={loadingOlder}>
                      {loadingOlder ? 'Loading...' : 'Load older messages'}
                    </button>
                  </div>
                )}
                {loadingMessages ? (
                  <Spinner label="Loading messages..." />
                ) : messages.length ? (
                  messages.map((message) => {
                    const mine = String(message.sender?._id || message.sender) === String(user._id);
                    return (
                      <div
                        key={message._id}
                        className={`max-w-[80%] rounded-3xl px-4 py-3 ${mine ? 'ml-auto bg-brand-600 text-white' : 'bg-stone-100'}`}
                      >
                        <p>{message.message}</p>
                        <p className={`mt-1 text-xs ${mine ? 'text-brand-100' : 'text-stone-500'}`}>
                          {new Date(message.createdAt).toLocaleTimeString()}{' '}
                          {mine && message.readAt ? '• Read' : ''}
                        </p>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-center text-stone-500">No messages yet.</p>
                )}
                {typing && <p className="text-sm text-stone-500">Typing...</p>}
                <div ref={bottomRef} />
              </div>
              <form className="flex gap-3 border-t p-4" onSubmit={send}>
                <input
                  className="input"
                  value={text}
                  maxLength={3000}
                  placeholder="Write a message"
                  onChange={(event) => {
                    setText(event.target.value);
                    getSocket().emit('typing', {
                      conversationId: selected._id,
                      isTyping: Boolean(event.target.value),
                    });
                  }}
                  onBlur={() =>
                    getSocket().emit('typing', {
                      conversationId: selected._id,
                      isTyping: false,
                    })
                  }
                />
                <button className="btn-primary" disabled={sending || !text.trim()}>
                  <Send size={17} />
                  {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/notifications', { params: { page, limit: 20 } });
      setNotifications(data.data.notifications);
      setPagination(data.data.pagination);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [page]);
  useEffect(() => {
    load();
  }, [load]);
  async function markRead(id) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.patch(`/notifications/${id}/read`);
      notifyNotificationsChanged();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  async function markAll() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api.patch('/notifications/read-all');
      notifyNotificationsChanged();
      await load();
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusy(false);
    }
  }
  function notificationLink(notification) {
    const resource = notification.relatedResource;
    if (!resource?.resourceId) return null;
    if (resource.resourceType === 'conversation') return '/messages';
    if (resource.resourceType === 'claim') return '/my-claims';
    if (resource.resourceType === 'item') return `/items/${resource.resourceId}`;
    return null;
  }
  return (
    <div>
      <PageHeader
        eyebrow="Notifications"
        title="Updates"
        action={
          <button className="btn-secondary" onClick={markAll} disabled={busy}>
            <CheckCheck size={17} />
            Mark all read
          </button>
        }
      />
      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !notifications.length ? (
        <EmptyState
          title="No notifications"
          message="Claim and message updates will appear here."
        />
      ) : (
        <div className="space-y-4">
          {notifications.map((notification) => {
            const link = notificationLink(notification);
            return (
              <article
                className={`card flex gap-4 ${notification.isRead ? 'opacity-70' : ''}`}
                key={notification._id}
              >
                <Bell className="mt-1 text-brand-600" />
                <div className="flex-1">
                  <h2 className="font-bold">{notification.title}</h2>
                  <p className="mt-1 text-stone-600">{notification.message}</p>
                  <p className="mt-2 text-xs text-stone-500">
                    {new Date(notification.createdAt).toLocaleString()}
                  </p>
                  {link && (
                    <Link className="mt-2 inline-block font-semibold text-brand-700" to={link}>
                      Open update
                    </Link>
                  )}
                </div>
                {!notification.isRead && (
                  <button
                    className="btn-secondary h-fit"
                    disabled={busy}
                    onClick={() => markRead(notification._id)}
                  >
                    Mark read
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
      {!loading && !error && pagination?.pages > 1 && (
        <div className="mt-8 flex justify-center gap-3">
          <button
            className="btn-secondary"
            disabled={page <= 1}
            onClick={() => setPage((current) => current - 1)}
          >
            Previous
          </button>
          <span className="py-2 text-sm">
            Page {pagination.page} of {pagination.pages}
          </span>
          <button
            className="btn-secondary"
            disabled={page >= pagination.pages}
            onClick={() => setPage((current) => current + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [deletePassword, setDeletePassword] = useState('');
  const [sessions, setSessions] = useState([]);
  const [profile, setProfile] = useState({ name: user.name, phone: user.phone || '' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState('');
  async function saveProfile(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      const { data } = await api.patch('/users/profile', {
        name: profile.name,
        phone: profile.phone || null,
      });
      setUser(data.data.user);
      setMessage('Profile updated.');
    } catch (err) {
      setError(apiError(err));
    }
  }
  async function resendVerification() {
    if (busyAction) return;
    setBusyAction('verify');
    setError('');
    setMessage('');
    try {
      const { data } = await api.post('/auth/resend-verification');
      setMessage(data.message);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setBusyAction('');
    }
  }
  async function changePassword(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    try {
      await api.patch('/users/change-password', passwords);
      setPasswords({ currentPassword: '', newPassword: '' });
      setMessage('Password changed and session refreshed.');
    } catch (err) {
      setError(apiError(err));
    }
  }
  async function loadSessions() {
    try {
      const { data } = await api.get('/users/sessions');
      setSessions(data.data.sessions);
    } catch {
      setSessions([]);
    }
  }
  useEffect(() => {
    loadSessions();
  }, []);
  async function deleteMyAccount(event) {
    event.preventDefault();
    if (!window.confirm('Account permanent delete ho jayega — sare cards, chats aur data hat jayega. Pakka?')) return;
    setError('');
    setBusyAction('delete');
    try {
      await api.delete('/users/profile', { data: { password: deletePassword } });
      setUser(null);
      window.location.href = '/';
    } catch (err) {
      setError(apiError(err));
      setBusyAction('');
    }
  }
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        eyebrow="Profile"
        title="Profile settings"
        description={`${user.email} • ${user.role} • ${user.isEmailVerified ? 'Email verified' : 'Email not verified'}`}
      />
      {message && <p className="mb-5 rounded-2xl bg-emerald-50 p-3 text-emerald-800">{message}</p>}
      {error && <p className="mb-5 rounded-2xl bg-red-50 p-3 text-red-700">{error}</p>}
      {!user.isEmailVerified && (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3">
          <p className="text-stone-700">Your email is not verified yet.</p>
          <button
            type="button"
            className="btn-secondary"
            disabled={busyAction === 'verify'}
            onClick={resendVerification}
          >
            {busyAction === 'verify' ? 'Sending...' : 'Resend verification email'}
          </button>
        </div>
      )}
      <form className="card space-y-4" onSubmit={saveProfile}>
        <h2 className="text-xl font-bold">Personal details</h2>
        <div>
          <label className="label">Name</label>
          <input
            className="input"
            required
            minLength={2}
            maxLength={80}
            value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Phone</label>
          <input
            className="input"
            pattern="[+0-9 ()-]{7,20}"
            title="Enter a valid phone number or leave it blank"
            value={profile.phone}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
          />
        </div>
        <button className="btn-primary">Save profile</button>
      </form>
      <form className="card mt-6 space-y-4" onSubmit={changePassword}>
        <h2 className="text-xl font-bold">Change password</h2>
        <div>
          <label className="label">Current password</label>
          <input
            className="input"
            type="password"
            required
            maxLength={128}
            autoComplete="current-password"
            value={passwords.currentPassword}
            onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
          />
        </div>
        <div>
          <label className="label">New password</label>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            value={passwords.newPassword}
            onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
          />
        </div>
        <button className="btn-primary">Change password</button>
      </form>

      <div className="card mt-6">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Package />
          Profile image
        </h2>
        <div className="mt-4 flex items-center gap-4">
          <Avatar user={user} size="h-24 w-24 text-3xl" />
          {user.profileImage?.url && (
            <button
              type="button"
              className="btn-danger"
              disabled={busyAction === 'image'}
              onClick={async () => {
                if (!window.confirm('Profile photo remove kar dein?')) return;
                setBusyAction('image');
                setError('');
                setMessage('');
                try {
                  const { data } = await api.delete('/users/profile-image');
                  setUser(data.data.user);
                  setMessage('Profile photo removed.');
                } catch (err) {
                  setError(apiError(err));
                } finally {
                  setBusyAction('');
                }
              }}
            >
              Remove photo
            </button>
          )}
        </div>
        <input
          className="input mt-4"
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          disabled={busyAction === 'image'}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file || busyAction) return;
            if (file.size > 5 * 1024 * 1024) {
              setError('Profile image must be 5 MB or smaller.');
              return;
            }
            setBusyAction('image');
            setError('');
            setMessage('');
            const form = new FormData();
            form.append('profileImage', file);
            try {
              const { data } = await api.patch('/users/profile-image', form);
              setUser(data.data.user);
              setMessage('Profile image updated.');
            } catch (err) {
              setError(apiError(err));
            } finally {
              setBusyAction('');
            }
          }}
        />
        {busyAction === 'image' && <p className="mt-2 text-sm text-stone-600">Uploading...</p>}
      <div className="card mt-6 space-y-4">
        <h2 className="text-xl font-bold">Logged-in devices</h2>
        <p className="text-sm text-stone-600">Tumhara account in devices par login hai. Jo device pehchan me na aaye, use logout kar do.</p>
        {sessions.length === 0 ? (
          <p className="text-sm text-stone-500">Koi device nahi mila. Ek baar logout karke dobara login karo, phir yahan dikhega.</p>
        ) : (
          <ul className="space-y-3">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 p-4">
                <div>
                  <p className="font-semibold">{session.device} {session.current && <span className="badge bg-amber-100 text-amber-800">This device</span>}</p>
                  <p className="text-sm text-stone-500">Login: {new Date(session.loginAt).toLocaleString()}</p>
                </div>
                {!session.current && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={async () => {
                      await api.delete(`/users/sessions/${session.id}`);
                      setMessage('Device logged out.');
                      loadSessions();
                    }}
                  >
                    Logout this device
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {sessions.length > 1 && (
          <button
            type="button"
            className="btn-secondary"
            onClick={async () => {
              await api.delete('/users/sessions/others');
              setMessage('All other devices logged out.');
              loadSessions();
            }}
          >
            Logout all other devices
          </button>
        )}
      </div>
      <form className="card mt-6 space-y-4 border-red-200" onSubmit={deleteMyAccount}>
        <h2 className="text-xl font-bold text-red-700">Delete my account</h2>
        <p className="text-sm text-stone-600">
          Ye permanent hai. Tumhare sare cards, chats, claims aur data hamesha ke liye hat jayega.
          Confirm karne ke liye apna password dalo.
        </p>
        <div>
          <label className="label">Password</label>
          <input
            className="input"
            type="password"
            required
            autoComplete="current-password"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
          />
        </div>
        <button className="btn-danger" disabled={busyAction === 'delete'}>
          {busyAction === 'delete' ? 'Deleting...' : 'Permanently delete my account'}
        </button>
      </form>
      </div>
    </div>
  );
}
