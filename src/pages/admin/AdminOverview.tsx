import { useAsync } from '../../hooks/useAsync';
import { getOverview } from '../../services/admin';
import { Alert, Card, LoadingBlock, PageHeader, StatCard } from '../../components/ui/primitives';
import { BarChart } from '../../components/charts/BarChart';
import { formatDate } from '../../lib/time';

export function AdminOverview() {
  const { data, loading, error } = useAsync(getOverview);
  if (loading) return <LoadingBlock />;
  if (error || !data) return <Alert tone="red">{error?.message}</Alert>;
  return (
    <>
      <PageHeader title="Overview" subtitle="Participation and performance across all weekly challenges." />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
        <StatCard label="Registered participants" value={data.registered_participants} icon="users" />
        <StatCard label="Verified participants" value={data.verified_participants} icon="shield" />
        <StatCard label="This week's participants" value={data.weekly_participants} icon="calendar" hint={`${data.weekly_submissions} submitted`} />
        <StatCard label="Total submissions" value={data.total_submissions} icon="check" />
        <StatCard label="Average score" value={`${data.average_score}/5`} icon="star" />
        <StatCard label="Completion rate" value={`${data.completion_rate}%`} icon="chart" hint="Submitted / started" />
      </div>
      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="font-semibold text-navy-900">Participation trend</h2>
          <p className="text-sm text-slate-500">Started vs submitted per week</p>
          <div className="mt-4">
            <BarChart ariaLabel="Participation per week" valueLabel="Started" secondaryLabel="Submitted"
              data={data.participation_trend.map((t) => ({ label: `W${t.week_number}`, value: t.started, secondary: t.submitted }))} />
          </div>
        </Card>
        <Card>
          <h2 className="font-semibold text-navy-900">Average score per week</h2>
          <p className="text-sm text-slate-500">Out of 5</p>
          <div className="mt-4">
            <BarChart ariaLabel="Average score per week" max={5} valueLabel="Average score"
              data={data.participation_trend.map((t) => ({ label: `W${t.week_number}`, value: Number(t.average_score) }))} />
          </div>
        </Card>
        <Card className="xl:col-span-2">
          <h2 className="font-semibold text-navy-900">New registrations (last 12 weeks)</h2>
          <div className="mt-4">
            <BarChart ariaLabel="Registrations per week" valueLabel="Registrations"
              data={data.registration_trend.map((t) => ({ label: formatDate(t.week_start), value: t.registrations }))} />
          </div>
        </Card>
      </div>
    </>
  );
}
