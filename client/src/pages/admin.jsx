import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, ClipboardList, Flag, Package, Users } from 'lucide-react';
import api, { apiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { EmptyState, ErrorState, PageHeader, Spinner } from '../components/common/ui';

function AdminNav() {
  const { user } = useAuth();
  const links = [
    ['Dashboard', '/admin'],
    ...(user?.role === 'admin' ? [['Users', '/admin/users']] : []),
    ['Items', '/admin/items'],
    ['Claims', '/admin/claims'],
    ['Reports', '/admin/reports'],
    ['Analytics', '/admin/analytics'],
  ];
  return (
    <nav className="mb-8 flex flex-wrap gap-2">
      {links.map(([label, to]) => (
        <Link key={to} className="btn-secondary" to={to}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

function useAdminData(path, key, params) {
  const [data, setData] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const paramsKey = JSON.stringify(params || {});
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get(path, { params: JSON.parse(paramsKey) });
      setData(key ? response.data.data[key] : response.data.data);
      setPagination(response.data.data.pagination || null);
    } catch (err) {
      setError(apiError(err));
    } finally {
      setLoading(false);
    }
  }, [path, key, paramsKey]);
  useEffect(() => {
    load();
  }, [load]);
  return { data, pagination, loading, error, load };
}

function ListControls({ search, setSearch, status, setStatus, statuses = [] }) {
  return (
    <div className="card mb-6 grid gap-3 md:grid-cols-2">
      <input
        className="input"
        placeholder="Search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {statuses.length > 0 && (
        <select
          className="input"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          <option value="">All statuses</option>
          {statuses.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function PaginationControls({ pagination, page, setPage }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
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
  );
}

function useListState() {
  const [page, setPage] = useState(1);
  const [search, setSearchState] = useState('');
  const [status, setStatusState] = useState('');
  const setSearch = (value) => {
    setSearchState(value);
    setPage(1);
  };
  const setStatus = (value) => {
    setStatusState(value);
    setPage(1);
  };
  const params = { page, limit: 20 };
  if (search.trim()) params.search = search.trim();
  if (status) params.status = status;
  return { page, setPage, search, setSearch, status, setStatus, params };
}

export function AdminDashboardPage() {
  const { data, loading, error, load } = useAdminData('/admin/dashboard');
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  const stats = Object.entries(data.stats);
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Admin" title="Platform dashboard" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value]) => (
          <div className="card" key={label}>
            <p className="capitalize text-stone-600">{label.replace(/([A-Z])/g, ' $1')}</p>
            <p className="mt-2 text-4xl font-bold">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const list = useListState();
  const {
    data: users,
    pagination,
    loading,
    error,
    load,
  } = useAdminData('/admin/users', 'users', list.params);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  async function action(userId, path, body, success) {
    if (busyId) return;
    setBusyId(userId);
    setMessage('');
    try {
      await api.patch(path, body);
      setMessage(success);
      await load();
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyId('');
    }
  }
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Admin" title="User management" />
      <ListControls {...list} />
      {message && <p className="mb-5 rounded-2xl bg-brand-50 p-3">{message}</p>}
      {!users.length ? (
        <EmptyState title="No users found" message="Try a different search." />
      ) : (
        <div className="overflow-x-auto rounded-3xl border bg-cream shadow-soft">
          <table className="min-w-full">
            <thead className="bg-stone-50">
              <tr>
                <th className="table-cell">User</th>
                <th className="table-cell">Role</th>
                <th className="table-cell">Status</th>
                <th className="table-cell">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr className="border-t" key={user._id}>
                  <td className="table-cell">
                    <strong>{user.name}</strong>
                    <br />
                    <span className="text-stone-500">{user.email}</span>
                  </td>
                  <td className="table-cell">
                    <select
                      className="input min-w-32"
                      value={user.role}
                      disabled={user._id === currentUser._id || busyId === user._id}
                      onChange={(event) =>
                        action(
                          user._id,
                          `/admin/users/${user._id}/role`,
                          { role: event.target.value },
                          'Role updated',
                        )
                      }
                    >
                      <option value="user">User</option>
                      <option value="moderator">Moderator</option>
                      <option value="admin">Admin</option>
                    </select>
                  </td>
                  <td className="table-cell">
                    <span
                      className={`badge ${user.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}
                    >
                      {user.isActive ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="table-cell">
                    <button
                      className={user.isActive ? 'btn-danger' : 'btn-primary'}
                      disabled={user._id === currentUser._id || busyId === user._id}
                      onClick={() =>
                        action(
                          user._id,
                          `/admin/users/${user._id}/status`,
                          { isActive: !user.isActive },
                          user.isActive ? 'User suspended' : 'User activated',
                        )
                      }
                    >
                      {busyId === user._id ? 'Working...' : user.isActive ? 'Suspend' : 'Activate'}
                    </button>{' '}
                    <button
                      className="btn-danger"
                      disabled={user._id === currentUser._id || busyId === user._id}
                      onClick={async () => {
                        if (!window.confirm(`${user.name} (${user.email}) — permanently delete this account? All their cards and data will be removed.`)) return;
                        setBusyId(user._id);
                        setMessage('');
                        try {
                          await api.delete(`/admin/users/${user._id}`);
                          setMessage('User account permanently deleted');
                          await load();
                        } catch (err) {
                          setMessage(apiError(err));
                        } finally {
                          setBusyId('');
                        }
                      }}
                    >
                      Delete account
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PaginationControls pagination={pagination} page={list.page} setPage={list.setPage} />
    </div>
  );
}

export function AdminItemsPage() {
  const list = useListState();
  const {
    data: items,
    pagination,
    loading,
    error,
    load,
  } = useAdminData('/admin/items', 'items', list.params);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  async function remove(item) {
    if (busyId || !window.confirm(`Remove "${item.title}" from public listings?`)) return;
    setBusyId(item._id);
    setMessage('');
    try {
      await api.delete(`/admin/items/${item._id}`);
      setMessage('Item removed.');
      await load();
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyId('');
    }
  }
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Admin" title="Item management" />
      <ListControls
        {...list}
        statuses={['active', 'recovered', 'returned', 'expired', 'removed']}
      />
      {message && <p className="mb-5 rounded-2xl bg-brand-50 p-3">{message}</p>}
      {!items.length ? (
        <EmptyState title="No items" message="Item reports will appear here." />
      ) : (
        <div className="overflow-x-auto rounded-3xl border bg-cream shadow-soft">
          <table className="min-w-full">
            <thead className="bg-stone-50">
              <tr>
                <th className="table-cell">Item</th>
                <th className="table-cell">Reporter</th>
                <th className="table-cell">Status</th>
                <th className="table-cell">Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr className="border-t" key={item._id}>
                  <td className="table-cell">
                    <Link className="font-semibold text-brand-700" to={`/items/${item._id}`}>
                      {item.title}
                    </Link>
                    <br />
                    {item.type} • {item.category}
                  </td>
                  <td className="table-cell">
                    {item.createdBy?.name}
                    <br />
                    {item.createdBy?.email}
                  </td>
                  <td className="table-cell">{item.status}</td>
                  <td className="table-cell">
                    <button
                      className="btn-danger"
                      disabled={busyId === item._id || item.status === 'removed'}
                      onClick={() => remove(item)}
                    >
                      {busyId === item._id ? 'Working...' : 'Remove'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <PaginationControls pagination={pagination} page={list.page} setPage={list.setPage} />
    </div>
  );
}

export function AdminClaimsPage() {
  const list = useListState();
  const {
    data: claims,
    pagination,
    loading,
    error,
    load,
  } = useAdminData('/admin/claims', 'claims', list.params);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  async function update(claim, status) {
    if (busyId) return;
    if (
      status === 'approved' &&
      !window.confirm('Approve this claim? The item will be marked returned/recovered.')
    ) {
      return;
    }
    setBusyId(claim._id);
    setMessage('');
    try {
      await api.patch(`/claims/${claim._id}/status`, { status });
      setMessage(`Claim ${status}.`);
      await load();
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyId('');
    }
  }
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Admin" title="Claims management" />
      <ListControls
        {...list}
        statuses={['pending', 'approved', 'rejected', 'cancelled']}
      />
      {message && <p className="mb-5 rounded-2xl bg-brand-50 p-3">{message}</p>}
      {!claims.length ? (
        <EmptyState title="No claims" message="Claims will appear here." />
      ) : (
        <div className="space-y-4">
          {claims.map((claim) => (
            <article className="card" key={claim._id}>
              <div className="flex justify-between gap-3">
                <h2 className="font-bold">{claim.item?.title || 'Removed item'}</h2>
                <span className="badge bg-brand-50 text-brand-700">{claim.status}</span>
              </div>
              <p className="mt-2 text-sm text-stone-600">
                Claimant: {claim.claimant?.name} • Reporter: {claim.owner?.name}
              </p>
              <p className="mt-3">{claim.description}</p>
              <div className="mt-4 rounded-2xl bg-stone-50 p-4">
                <p className="text-sm font-semibold">Private proof</p>
                <p className="mt-1 text-stone-700">{claim.proofDetails}</p>
              </div>
              {claim.status === 'pending' && (
                <div className="mt-4 flex gap-3">
                  <button
                    className="btn-primary"
                    disabled={busyId === claim._id}
                    onClick={() => update(claim, 'approved')}
                  >
                    {busyId === claim._id ? 'Working...' : 'Approve'}
                  </button>
                  <button
                    className="btn-danger"
                    disabled={busyId === claim._id}
                    onClick={() => update(claim, 'rejected')}
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <PaginationControls pagination={pagination} page={list.page} setPage={list.setPage} />
    </div>
  );
}

export function AdminReportsPage() {
  const list = useListState();
  const {
    data: reports,
    pagination,
    loading,
    error,
    load,
  } = useAdminData('/admin/reports', 'reports', list.params);
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  async function update(report, status) {
    if (busyId) return;
    setBusyId(report._id);
    setMessage('');
    try {
      await api.patch(`/admin/reports/${report._id}/status`, { status });
      setMessage(`Report marked ${status}.`);
      await load();
    } catch (err) {
      setMessage(apiError(err));
    } finally {
      setBusyId('');
    }
  }
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Moderation" title="Reports management" />
      <ListControls
        {...list}
        statuses={['open', 'reviewing', 'resolved', 'dismissed']}
      />
      {message && <p className="mb-5 rounded-2xl bg-brand-50 p-3">{message}</p>}
      {!reports.length ? (
        <EmptyState title="No reports" message="Moderation reports will appear here." />
      ) : (
        <div className="space-y-4">
          {reports.map((report) => (
            <article className="card" key={report._id}>
              <div className="flex flex-wrap justify-between gap-3">
                <h2 className="font-bold">{report.reason}</h2>
                <span className="badge bg-amber-50 text-amber-800">{report.status}</span>
              </div>
              <p className="mt-2 text-sm text-stone-600">
                {report.targetType} • {report.targetId} • Reported by {report.reportedBy?.name}
              </p>
              {report.description && <p className="mt-3">{report.description}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {['reviewing', 'resolved', 'dismissed'].map((status) => (
                  <button
                    key={status}
                    className="btn-secondary"
                    disabled={busyId === report._id || report.status === status}
                    onClick={() => update(report, status)}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </article>
          ))}
        </div>
      )}
      <PaginationControls pagination={pagination} page={list.page} setPage={list.setPage} />
    </div>
  );
}

export function AdminAnalyticsPage() {
  const { user } = useAuth();
  const [categoryName, setCategoryName] = useState('');
  const [categories, setCategories] = useState([]);
  const [categoryMessage, setCategoryMessage] = useState('');
  const [busyCategory, setBusyCategory] = useState('');
  const loadCategories = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/categories');
      setCategories(data.data.categories);
    } catch (err) {
      setCategoryMessage(apiError(err));
    }
  }, []);
  useEffect(() => {
    loadCategories();
  }, [loadCategories]);
  async function createCategory(event) {
    event.preventDefault();
    if (busyCategory) return;
    setBusyCategory('create');
    setCategoryMessage('');
    try {
      const { data } = await api.post('/admin/categories', { name: categoryName.trim() });
      setCategoryName('');
      setCategoryMessage(data.message || 'Category saved. It is now available in report forms.');
      await loadCategories();
    } catch (err) {
      setCategoryMessage(apiError(err));
    } finally {
      setBusyCategory('');
    }
  }
  async function deleteCategory(name) {
    if (busyCategory || !window.confirm(`Deactivate category "${name}"?`)) return;
    setBusyCategory(name);
    setCategoryMessage('');
    try {
      await api.delete(`/admin/categories/${encodeURIComponent(name)}`);
      setCategoryMessage(`Category "${name}" deactivated.`);
      await loadCategories();
    } catch (err) {
      setCategoryMessage(apiError(err));
    } finally {
      setBusyCategory('');
    }
  }
  const { data, loading, error, load } = useAdminData('/admin/dashboard');
  if (loading) return <Spinner />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  const max = Math.max(1, ...data.byCategory.map((item) => item.count));
  return (
    <div>
      <AdminNav />
      <PageHeader eyebrow="Analytics" title="Platform analytics" />
      <div className="grid gap-5 md:grid-cols-4">
        <div className="card">
          <Users className="text-brand-600" />
          <p className="mt-3 text-3xl font-bold">{data.stats.users}</p>
          <p>Users</p>
        </div>
        <div className="card">
          <Package className="text-brand-600" />
          <p className="mt-3 text-3xl font-bold">{data.stats.items}</p>
          <p>Items</p>
        </div>
        <div className="card">
          <ClipboardList className="text-brand-600" />
          <p className="mt-3 text-3xl font-bold">{data.stats.claims}</p>
          <p>Claims</p>
        </div>
        <div className="card">
          <Flag className="text-brand-600" />
          <p className="mt-3 text-3xl font-bold">{data.stats.openReports}</p>
          <p>Open reports</p>
        </div>
      </div>
      <section className="card mt-8">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <BarChart3 />
          Items by category
        </h2>
        <div className="mt-6 space-y-4">
          {data.byCategory.map((item) => (
            <div key={item._id}>
              <div className="mb-1 flex justify-between text-sm">
                <span>{item._id}</span>
                <strong>{item.count}</strong>
              </div>
              <div className="h-3 rounded-full bg-stone-100">
                <div
                  className="h-3 rounded-full bg-brand-600"
                  style={{ width: `${(item.count / max) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="card mt-8">
        <h2 className="text-xl font-bold">Categories</h2>
        <p className="mt-2 text-stone-600">
          Active categories available in browse and report forms.
        </p>
        {categoryMessage && (
          <p className="mt-3 rounded-2xl bg-brand-50 p-3 text-sm">{categoryMessage}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {categories.map((name) => (
            <span key={name} className="badge bg-stone-100">
              {name}
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="ml-2 font-bold text-red-600 disabled:opacity-50"
                  disabled={busyCategory === name}
                  onClick={() => deleteCategory(name)}
                  aria-label={`Deactivate ${name}`}
                >
                  ×
                </button>
              )}
            </span>
          ))}
        </div>
        {user?.role === 'admin' && (
          <form className="mt-5 flex flex-wrap gap-3" onSubmit={createCategory}>
            <input
              className="input max-w-sm"
              value={categoryName}
              onChange={(event) => setCategoryName(event.target.value)}
              placeholder="New category name"
              required
              minLength={2}
              maxLength={60}
            />
            <button className="btn-primary" disabled={busyCategory === 'create'}>
              {busyCategory === 'create' ? 'Saving...' : 'Add category'}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
