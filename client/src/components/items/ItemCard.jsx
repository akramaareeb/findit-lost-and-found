import { Link } from 'react-router-dom';
import { CalendarDays, CheckCircle2, MapPin, PackageSearch } from 'lucide-react';
import { imageUrl } from '../../services/api';

function timeAgo(date) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  return new Date(date).toLocaleDateString();
}
export default function ItemCard({ item, match }) {
  const image = item.images?.[0]?.url;
  return (
    <article className="overflow-hidden rounded-3xl border border-stone-200 bg-cream shadow-soft transition hover:-transtone-y-0.5">
      <Link to={`/items/${item._id}`} className="block">
        <div className="relative flex aspect-[16/10] items-center justify-center bg-stone-100">
          {image ? (
            <img src={imageUrl(image)} alt={item.title} className="h-full w-full object-cover" />
          ) : (
            <PackageSearch size={52} className="text-stone-400" />
          )}
          {(item.status === 'recovered' || item.status === 'returned') && (
            <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-sm font-bold text-white shadow">
              <CheckCircle2 size={16} /> Recovered
            </span>
          )}
        </div>
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`badge ${item.type === 'lost' ? 'bg-orange-100 text-orange-800' : 'bg-brand-50 text-brand-700'}`}
            >
              {item.type}
            </span>
            <span className="badge bg-stone-100 text-stone-700">{item.category}</span>
            <span className="badge bg-brand-50 text-brand-700">{item.status}</span>
            {match && (
              <span className="badge bg-amber-100 text-amber-800">{match.score}% match</span>
            )}
          </div>
          <h3 className="mt-3 line-clamp-2 text-lg font-bold">{item.title}</h3>
          <p className="mt-2 line-clamp-2 text-sm text-stone-600">{item.description}</p>
          <div className="mt-4 space-y-1 text-sm text-stone-600">
            <p className="flex items-center gap-2">
              <MapPin size={16} />
              {item.location?.label}
              {item.location?.city ? `, ${item.location.city}` : ''}
            </p>
            <p className="flex items-center gap-2">
              <CalendarDays size={16} />
              {new Date(item.dateLostOrFound).toLocaleDateString()} • {timeAgo(item.createdAt || item.dateLostOrFound)}
            </p>
          </div>
          {match?.reasons?.length > 0 && (
            <p className="mt-3 text-sm text-amber-700">{match.reasons.join(' • ')}</p>
          )}
        </div>
      </Link>
    </article>
  );
}
