import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../lib/api';
import { ErrorNote, PageHeader, Spinner, Stat } from '../components/ui';

interface Overview {
  totals: { published: number; breaking: number; totalViews: number; breakingViews: number; averageViews: number };
  topStories: { id: string; headline: string; section: string; author: string; isBreaking: boolean; views: number }[];
  sections: { section: string; published: number }[];
  daily: { day: string; views: number }[];
}

export default function Analytics() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<Overview>('/analytics/overview').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Spinner />;

  const daily = data.daily.map((d) => ({ day: new Date(d.day).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), views: d.views }));

  return (
    <>
      <PageHeader title="Analytics" description="How published work performed over the last month." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Published articles" value={data.totals.published} />
        <Stat label="Total page views" value={data.totals.totalViews.toLocaleString()} />
        <Stat label="Average per article" value={data.totals.averageViews.toLocaleString()} />
        <Stat label="Breaking-news views" value={data.totals.breakingViews.toLocaleString()} tone="breaking" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-4 font-display text-lg font-bold">Daily page views</h2>
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={daily}>
              <CartesianGrid stroke="#e3e6ec" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} tickLine={false} />
              <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Line type="monotone" dataKey="views" stroke="#101a33" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </section>

        <section className="card">
          <h2 className="mb-4 font-display text-lg font-bold">Published by section</h2>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={data.sections}>
              <CartesianGrid stroke="#e3e6ec" vertical={false} />
              <XAxis dataKey="section" tick={{ fontSize: 11 }} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="published" fill="#2b4068" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>

      <section className="mt-6">
        <h2 className="mb-3 font-display text-lg font-bold">Top stories</h2>
        <div className="overflow-hidden rounded-lg border border-rule">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr>
                <th className="th">Story</th>
                <th className="th">Section</th>
                <th className="th">Reporter</th>
                <th className="th text-right">Views</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {data.topStories.map((s) => (
                <tr key={s.id}>
                  <td className="td font-medium">
                    {s.headline}
                    {s.isBreaking && <span className="ml-2 text-xs text-breaking">breaking</span>}
                  </td>
                  <td className="td">{s.section}</td>
                  <td className="td">{s.author}</td>
                  <td className="td text-right tabular-nums">{s.views.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
