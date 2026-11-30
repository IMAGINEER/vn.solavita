'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { PlanRoi } from '../_lib/calc'
import { formatKwh } from '../_lib/format'

interface SavingsSectionProps {
  metrics: PlanRoi
  /** Region from the consultation - surfaced in the breakdown so the
   *  customer can see which yield was applied. */
  region?: string
}

interface MetricRow {
  label: string
  value: string
  sub: string
  /** When true, value renders in emerald to highlight the headline number. */
  highlight?: boolean
}

/**
 * Output grid + the "Giả định chính" disclosure.
 *
 * Site Việt Nam chưa công bố giá bán, nên phần này chỉ trình bày các chỉ
 * số **không có đơn vị tiền**: sản lượng năm đầu, điện tự tiêu thụ và
 * điện phát lên lưới. Mọi con số tiền (đầu tư, tiết kiệm, hoàn vốn) đều
 * được báo giá theo cấu hình sau khảo sát.
 *
 * Layout: 3 cols on lg, 2 cols on sm, 1 col on mobile.
 */
export default function SavingsSection({ metrics, region }: SavingsSectionProps) {
  const [detailedOpen, setDetailedOpen] = useState(false)

  const selfConsumptionPct =
    metrics.annualGenerationKwh > 0
      ? Math.round((metrics.annualSelfConsumedKwh / metrics.annualGenerationKwh) * 100)
      : 0

  const rows: MetricRow[] = [
    {
      label: 'Sản lượng điện năm đầu',
      value: formatKwh(metrics.annualGenerationKwh),
      sub: 'Ước tính từ công suất lắp đặt và sản lượng vùng',
      highlight: true,
    },
    {
      label: 'Điện tự tiêu thụ',
      value: formatKwh(metrics.annualSelfConsumedKwh),
      sub: `${selfConsumptionPct}% sản lượng được dùng tại chỗ`,
    },
    {
      label: 'Điện phát lên lưới',
      value: formatKwh(metrics.annualExportedKwh),
      sub: 'Phần dư sau tự tiêu thụ · chưa tính thu nhập',
    },
  ]

  return (
    <section className="space-y-3">
      <h2 className="text-xl md:text-2xl font-cw-bold text-uk-navy">
        Hệ thống tạo ra bao nhiêu điện?
      </h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {rows.map((row) => (
          <div
            key={row.label}
            className="rounded-2xl p-5 bg-white border border-uk-line hover:border-uk-teal/40 hover:shadow-md transition-all"
          >
            <div className="text-xs font-cw-regular text-uk-slate">{row.label}</div>
            <div
              className={
                'mt-2 text-2xl md:text-3xl font-cw-bold tabular-nums ' +
                (row.highlight ? 'text-uk-emerald' : 'text-uk-teal-dark')
              }
            >
              {row.value}
            </div>
            <div className="mt-1 text-xs text-uk-slate">{row.sub}</div>
          </div>
        ))}
      </div>

      {/* Data-source disclosure. Generation depends on the per-region
          yield, which is still provisional for Viet Nam. */}
      <p className="mt-3 text-xs text-uk-slate/70 leading-relaxed">
        <strong className="font-cw-bold text-uk-slate">Giá trị tạm tính</strong>
        {' — '}
        sản lượng điện theo khu vực và hiệu suất hệ thống là các ước tính đang chờ xác nhận. Sản lượng được điều chỉnh theo khu vực{region ? ` cho ${region}` : ' (mặc định Việt Nam)'}.
        TBD — sản lượng riêng theo vùng tại Việt Nam (chờ xác nhận)
      </p>

      <button
        type="button"
        onClick={() => setDetailedOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-uk-teal hover:text-uk-teal-dark text-sm font-cw-bold transition-colors mt-2"
        aria-expanded={detailedOpen}
      >
        Giả định chính
        <ChevronDown
          className={'w-4 h-4 transition-transform duration-200 ' + (detailedOpen ? 'rotate-180' : '')}
          strokeWidth={2}
        />
      </button>

      {detailedOpen && (
        <div className="rounded-xl bg-uk-teal-soft/40 border border-uk-line p-5 text-sm text-uk-slate leading-relaxed">
          <strong className="block text-uk-navy font-cw-bold mb-2">
            Giả định chính
          </strong>
          <div className="space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span>Nhu cầu điện hằng năm của hộ</span>
              <span>{formatKwh(metrics.appliedAnnualKwh)}</span>
            </div>
            <div className="flex justify-between">
              <span>Sản lượng vùng áp dụng</span>
              <span>{metrics.appliedRegionYield.toLocaleString('vi-VN')} kWh/kWp/năm</span>
            </div>
            <div className="flex justify-between">
              <span>Tỷ lệ tự tiêu thụ</span>
              <span>{selfConsumptionPct}%</span>
            </div>
            <div className="flex justify-between border-t border-uk-line pt-2 mt-2 font-cw-bold text-uk-navy">
              <span>Sản lượng năm đầu</span>
              <span>{formatKwh(metrics.annualGenerationKwh)}</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-uk-slate/80">
            Sản lượng 30 năm áp dụng đường cong suy giảm của tấm pin (năm 1 =
            100%, năm 10 ≈ 95,7%, năm 30 = 85%). Chi phí đầu tư, mức tiết kiệm
            và thời gian hoàn vốn được báo theo cấu hình sau khảo sát.
            TBD — giá bán và biểu giá EVN tại Việt Nam (chờ xác nhận)
          </p>
        </div>
      )}
    </section>
  )
}