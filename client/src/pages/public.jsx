import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  MessageCircle,
  PackageSearch,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import api, { apiError, imageUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES } from '../constants/categories';
import ItemCard from '../components/items/ItemCard';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/ui';

export function LandingPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/items', { params: { limit: 6 } });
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
  return (
    <div>
      <section className="overflow-hidden rounded-[2rem] bg-brand-900 px-6 py-14 text-white sm:px-12">
        <p className="inline-flex items-center gap-2 rounded-full bg-amber-300 px-4 py-2 text-sm font-semibold text-brand-950">
          <Sparkles size={16} />
          Smart lost & found matching
        </p>
        <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight sm:text-6xl">
          Lost something? Found something? Bring it home.
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-brand-100">
          Report belongings, discover possible matches, verify ownership privately and chat safely
          with the other person.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link className="btn-primary" to="/report?type=lost">
            Report lost item <ArrowRight size={17} />
          </Link>
          <Link className="btn-secondary" to="/report?type=found">
            Report found item
          </Link>
          <Link className="rounded-full px-5 py-2.5 font-semibold text-white underline" to="/items">
            Browse reports
          </Link>
        </div>
      </section>
      <section className="mt-10 grid gap-5 md:grid-cols-3">
        {[
          [
            PackageSearch,
            'Report clearly',
            'Add photos, location, date and identifying details without exposing private proof.',
          ],
          [
            Sparkles,
            'See possible matches',
            'FindIt scores category, title, description, location, date and tags.',
          ],
          [
            ShieldCheck,
            'Verify before handover',
            'Claims and private proof stay between the claimant and reporter.',
          ],
        ].map(([Icon, title, text]) => (
          <div className="card" key={title}>
            <Icon className="text-brand-600" size={30} />
            <h2 className="mt-4 text-xl font-bold">{title}</h2>
            <p className="mt-2 text-stone-600">{text}</p>
          </div>
        ))}
      </section>
      <section className="mt-14">
        <PageHeader
          eyebrow="Latest reports"
          title="Recently reported items"
          action={
            <Link className="btn-secondary" to="/items">
              View all
            </Link>
          }
        />
        {loading ? (
          <Spinner label="Loading latest reports..." />
        ) : error ? (
          <ErrorState message={error} onRetry={load} />
        ) : items.length ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <ItemCard key={item._id} item={item} />
            ))}
          </div>
        ) : (
          <EmptyState
            title="No active reports yet"
            message="Be the first person to report a lost or found item."
          />
        )}
      </section>
    </div>
  );
}
export function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="About FindIt" title="A safer way to recover belongings" />
      <div className="card space-y-4 text-stone-700">
        <p>
          FindIt connects people who lost belongings with people who found them. Smart matching
          suggests possible connections, but people always verify ownership before handover.
        </p>
        <p>
          Private claim proof is never shown in public search. Role-based moderation helps remove
          fraudulent reports and suspend abusive accounts.
        </p>
        <Link className="btn-primary" to="/how-it-works">
          See how it works
        </Link>
      </div>
    </div>
  );
}
export function HowItWorksPage() {
  const steps = [
    ['1. Report', 'Create a lost or found report with photos, approximate location and date.'],
    ['2. Match', 'Review scored suggestions and the reasons behind each possible match.'],
    ['3. Claim', 'Send private identifying proof to the reporter.'],
    [
      '4. Chat and verify',
      'Use secure chat, agree on a safe public handover and mark the item recovered.',
    ],
  ];
  return (
    <div>
      <PageHeader eyebrow="How it works" title="From report to recovery" />
      <div className="grid gap-5 md:grid-cols-2">
        {steps.map(([title, text]) => (
          <div className="card" key={title}>
            <CheckCircle2 className="text-emerald-600" />
            <h2 className="mt-3 text-xl font-bold">{title}</h2>
            <p className="mt-2 text-stone-600">{text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
export function BrowseItemsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [categories, setCategories] = useState(CATEGORIES);
  const [searchText, setSearchText] = useState(searchParams.get('search') || '');
  const [cityText, setCityText] = useState(searchParams.get('city') || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const allowed = ['search', 'category', 'type', 'city', 'status', 'sort', 'page', 'limit'];
      const params = {};
      for (const key of allowed) {
        const value = searchParams.get(key);
        if (value) params[key] = value;
      }
      if (params.type && !['lost', 'found'].includes(params.type)) delete params.type;
      if (params.status && !['active', 'recovered', 'returned', 'expired'].includes(params.status)) delete params.status;
      if (params.sort && !['newest', 'oldest', 'date-desc', 'date-asc'].includes(params.sort)) delete params.sort;
      const page = Number(params.page);
      if (!Number.isInteger(page) || page < 1) delete params.page;
      const limit = Number(params.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > 50) delete params.limit;
      const { data } = await api.get('/items', { params });
      if (sequence !== requestSequence.current) return;
      const resultPagination = data.data.pagination;
      if (resultPagination.pages > 0 && resultPagination.page > resultPagination.pages) {
        const next = new URLSearchParams(searchParams);
        next.set('page', String(resultPagination.pages));
        setSearchParams(next, { replace: true });
        return;
      }
      setItems(data.data.items);
      setPagination(resultPagination);
    } catch (err) {
      if (sequence === requestSequence.current) setError(apiError(err));
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [searchParams, setSearchParams]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api
      .get('/categories')
      .then(({ data }) => setCategories(data.data.categories))
      .catch(() => {});
  }, []);
  const update = useCallback(
    (name, value) => {
      const next = new URLSearchParams(searchParams);
      if (value) next.set(name, value);
      else next.delete(name);
      if (name !== 'page') next.delete('page');
      setSearchParams(next);
    },
    [searchParams, setSearchParams],
  );
  useEffect(() => {
    setSearchText(searchParams.get('search') || '');
    setCityText(searchParams.get('city') || '');
  }, [searchParams]);
  useEffect(() => {
    const currentSearch = searchParams.get('search') || '';
    const currentCity = searchParams.get('city') || '';
    if (searchText === currentSearch && cityText === currentCity) return undefined;
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (searchText.trim()) next.set('search', searchText.trim());
      else next.delete('search');
      if (cityText.trim()) next.set('city', cityText.trim());
      else next.delete('city');
      next.delete('page');
      setSearchParams(next);
    }, 450);
    return () => clearTimeout(timer);
  }, [cityText, searchParams, searchText, setSearchParams]);
  function clearFilters() {
    setSearchText('');
    setCityText('');
    setSearchParams({});
  }
  return (
    <div>
      <PageHeader
        eyebrow="Browse"
        title="Lost & found reports"
        description="Search active reports by keyword, category, type and city."
      />
      <div className="card mb-8 grid gap-4 md:grid-cols-5">
        <input
          className="input md:col-span-2"
          placeholder="Search wallet, phone, keys..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && update('search', e.currentTarget.value.trim())}
        />
        <select
          className="input"
          value={searchParams.get('type') || ''}
          onChange={(e) => update('type', e.target.value)}
        >
          <option value="">Lost & found</option>
          <option value="lost">Lost</option>
          <option value="found">Found</option>
        </select>
        <select
          className="input"
          value={searchParams.get('category') || ''}
          onChange={(e) => update('category', e.target.value)}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          className="input"
          value={searchParams.get('sort') || 'newest'}
          onChange={(e) => update('sort', e.target.value)}
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="date-desc">Latest date</option>
          <option value="date-asc">Earliest date</option>
        </select>
        <input
          className="input md:col-span-2"
          placeholder="City"
          value={cityText}
          onChange={(e) => setCityText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && update('city', e.currentTarget.value.trim())}
        />
        <button className="btn-secondary" onClick={clearFilters}>
          Clear filters
        </button>
      </div>
      {loading ? (
        <Spinner />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : items.length ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ItemCard key={item._id} item={item} />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No matching reports"
          message="Try a different keyword, category or city."
        />
      )}
      {!loading && !error && pagination?.pages > 1 && (
        <div className="mt-8 flex justify-center gap-3">
          <button
            className="btn-secondary"
            disabled={pagination.page <= 1}
            onClick={() => update('page', pagination.page - 1)}
          >
            Previous
          </button>
          <span className="py-2 text-sm">
            Page {pagination.page} of {pagination.pages}
          </span>
          <button
            className="btn-secondary"
            disabled={pagination.page >= pagination.pages}
            onClick={() => update('page', pagination.page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
export function ItemDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [item, setItem] = useState(null);
  const [busyAction, setBusyAction] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [claim, setClaim] = useState({ description: '', proofDetails: '' });
  const [message, setMessage] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/items/${id}`);
      setItem(data.data.item);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  if (loading) return <Spinner />;
  if (error || !item) return <ErrorState message={error || 'Item not found'} onRetry={load} />;
  const ownerId = item.createdBy?._id || item.createdBy;
  const isOwner = user && String(ownerId) === String(user._id);
  async function submitClaim(event) {
    event.preventDefault();
    if (busyAction) return;
    setBusyAction('claim');
    setMessage('');
    try {
      await api.post('/claims', { itemId: item._id, ...claim });
      setMessage('Claim submitted. The reporter can now review your private proof.');
      setClaim({ description: '', proofDetails: '' });
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyAction('');
    }
  }
  async function messageOwner() {
    if (busyAction) return;
    setBusyAction('message');
    setMessage('');
    try {
      await api.post('/conversations', {
        participantId: ownerId,
        relatedItemId: item._id,
        message: `Hi, I am contacting you about "${item.title}".`,
      });
      navigate('/messages');
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyAction('');
    }
  }
  async function reportItem() {
    if (busyAction) return;
    const reason = window.prompt('Why are you reporting this item? (3-160 characters)');
    if (!reason) return;
    if (reason.trim().length < 3 || reason.trim().length > 160) {
      setMessage('Report reason must be between 3 and 160 characters.');
      return;
    }
    setBusyAction('report');
    setMessage('');
    try {
      await api.post('/reports', { targetType: 'item', targetId: item._id, reason: reason.trim() });
      setMessage('Report submitted for moderation review.');
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyAction('');
    }
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
      <section>
        <div className="grid gap-4 sm:grid-cols-2">
          {item.images?.length ? (
            item.images.map((image) => (
              <img
                key={image.publicId}
                src={imageUrl(image.url)}
                alt={item.title}
                className="aspect-[4/3] w-full rounded-3xl object-cover"
              />
            ))
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-3xl bg-stone-100">
              <PackageSearch size={64} className="text-stone-400" />
            </div>
          )}
        </div>
        <div className="card mt-6">
          <div className="flex flex-wrap gap-2">
            <span className="badge bg-brand-50 text-brand-700">{item.type}</span>
            <span className="badge bg-stone-100">{item.category}</span>
            <span className="badge bg-emerald-50 text-emerald-700">{item.status}</span>
          </div>
          <h1 className="mt-4 text-3xl font-bold">{item.title}</h1>
          <p className="mt-4 whitespace-pre-line text-stone-700">{item.description}</p>
          <p className="mt-5 flex items-center gap-2 text-stone-600">
            <MapPin size={18} />
            {item.location?.label}
            {item.location?.city ? `, ${item.location.city}` : ''}
          </p>
          <p className="mt-2 text-stone-600">
            Date: {new Date(item.dateLostOrFound).toLocaleDateString()} • Reported by{' '}
            {item.createdBy?.name || 'FindIt user'}
          </p>
          {item.tags?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {item.tags.map((tag) => (
                <span className="badge bg-stone-100" key={tag}>
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>
      <aside className="card h-fit">
        <h2 className="text-xl font-bold">Think this is yours?</h2>
        <p className="mt-2 text-sm text-stone-600">
          Send private identifying proof. Do not include OTPs, passwords or bank details.
        </p>
        {message && (
          <p className="mt-4 rounded-2xl bg-brand-50 p-3 text-sm text-brand-800">{message}</p>
        )}
        {!user ? (
          <Link
            className="btn-primary mt-5 w-full"
            to="/login"
            state={{ from: `${location.pathname}${location.search}` }}
          >
            Login to claim
          </Link>
        ) : isOwner ? (
          <Link className="btn-primary mt-5 w-full" to={`/items/${item._id}/edit`}>
            Manage your report
          </Link>
        ) : (
          <>
            {item.status !== 'active' ? (
              <p className="mt-5 rounded-2xl bg-stone-100 p-3 text-sm text-stone-700">
                This report is {item.status}, so new claims are closed.
              </p>
            ) : (
            <form className="mt-5 space-y-4" onSubmit={submitClaim}>
              <div>
                <label className="label">Why do you believe it is yours?</label>
                <textarea
                  className="input"
                  rows="3"
                  required
                  minLength={10}
                  maxLength={2000}
                  value={claim.description}
                  onChange={(e) => setClaim({ ...claim, description: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Private proof details</label>
                <textarea
                  className="input"
                  rows="3"
                  required
                  minLength={5}
                  maxLength={2000}
                  value={claim.proofDetails}
                  onChange={(e) => setClaim({ ...claim, proofDetails: e.target.value })}
                />
              </div>
              <button className="btn-primary w-full" disabled={Boolean(busyAction)}>
                {busyAction === 'claim' ? 'Submitting...' : 'Submit claim'}
              </button>
            </form>
            )}
            <button
              className="btn-secondary mt-3 w-full"
              onClick={messageOwner}
              disabled={Boolean(busyAction)}
            >
              <MessageCircle size={17} />
              {busyAction === 'message' ? 'Opening chat...' : 'Message reporter'}
            </button>
            <button
              className="mt-3 w-full text-sm font-semibold text-red-600 disabled:opacity-50"
              onClick={reportItem}
              disabled={Boolean(busyAction)}
            >
              {busyAction === 'report' ? 'Submitting report...' : 'Report this item'}
            </button>
          </>
        )}
      </aside>
    </div>
  );
}
