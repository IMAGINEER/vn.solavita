import { requireAdmin } from '@/lib/auth'
import { isRestrictedAdmin } from '@/lib/admin-access'
import { fetchAdminLeads } from '@/lib/leads-data'
import { DataErrorNotice } from '../DataErrorNotice'
import { LeadsTabs } from './LeadsTabs'

export const dynamic = 'force-dynamic'

export default async function LeadsPage() {
  const user = await requireAdmin()
  const restricted = isRestrictedAdmin(user)
  const { leads, metaLeads, metaError, error } = await fetchAdminLeads(restricted)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-cw-bold text-uk-navy">
          潜在客户
        </h1>
        <p className="mt-1 text-sm text-uk-slate">
          {restricted
            ? 'Meta 获客：来自 Meta Instant Form 获客广告的线索，最新在前。'
            : '来自 vn.solavita.com 的咨询请求，最新在前；Meta 获客 为 Instant Form 获客广告线索，Meta合格线索 为 Meta 获客中已成交线索同步至 Conversions API 的记录。'}
        </p>
      </div>
      {error ? (
        <DataErrorNotice scope="潜在客户" error={error} />
      ) : (
        <LeadsTabs
          leads={leads}
          metaLeads={metaLeads}
          metaError={metaError}
          restricted={restricted}
        />
      )}
    </div>
  )
}