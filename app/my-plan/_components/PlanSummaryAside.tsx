'use client'

import { ShieldCheck } from 'lucide-react'
import ContactSuccessCard from './ContactSuccessCard'
import type { Plan, PlanRoi } from '../_lib/calc'
import { formatKwh, formatKw } from '../_lib/format'

interface PlanSummaryAsideProps {
  plan: Plan
  metrics: PlanRoi
  systemKw: number
  onContactExpert: () => void
  /** When true, the summary / CTA swap for an inline success card. */
  submitted?: boolean
  /** Optional "← Back to plan" reset action shown on the success card. */
  onBackToPlan?: () => void
}

/**
 * Sticky right-rail summary. Shows the active plan's name, fixed
 * configuration, first-year generation, and the Talk-to-an-expert CTA.
 *
 * Giá bán / tiết kiệm / thời gian hoàn vốn không hiển thị trên site
 * Việt Nam — mỗi hệ thống được báo giá theo cấu hình sau khảo sát, nên
 * rail này chỉ tổng hợp phần cứng và sản lượng.
 *
 * After `submitted` flips true, the entire body becomes the success
 * card - the customer keeps the same visual anchor on the right rail
 * but the numbers are hidden behind a confirmation so the next step is
 * unambiguous.
 */
export default function PlanSummaryAside({
  plan,
  metrics,
  systemKw,
  onContactExpert,
  submitted,
  onBackToPlan,
}: PlanSummaryAsideProps) {
  return (
    <aside className="rounded-2xl p-6 bg-white border border-uk-line shadow-sm flex flex-col gap-4">
      {submitted ? (
        <ContactSuccessCard onBackToPlan={onBackToPlan} />
      ) : (
        <>
          <div>
            <h3 className="text-lg font-cw-bold text-uk-navy">Tóm tắt phương án của bạn</h3>
            <p className="mt-1 text-xs text-uk-slate">{plan.subtitle}</p>
          </div>

          <div className="rounded-xl bg-uk-teal-soft/40 border border-uk-line px-3 py-2">
            <div className="text-base font-cw-bold text-uk-teal-dark">
              {plan.name}
            </div>
          </div>

          {/* Configuration rows */}
          <div className="space-y-2">
            <div className="flex justify-between items-baseline text-sm">
              <span className="text-uk-slate">Công suất hệ thống</span>
              <b className="font-cw-bold text-uk-navy tabular-nums">
                {formatKw(systemKw)}
              </b>
            </div>
            <div className="flex justify-between items-baseline text-sm">
              <span className="text-uk-slate">Dung lượng pin lưu trữ</span>
              <b className="font-cw-bold text-uk-navy tabular-nums">
                {plan.batteryKwh > 0 ? `${plan.batteryKwh} kWh` : '-'}
              </b>
            </div>
            <div className="flex justify-between items-baseline text-sm">
              <span className="text-uk-slate">Bộ biến tần</span>
              <b className="font-cw-bold text-uk-navy tabular-nums">
                {plan.inverterKw} kW
              </b>
            </div>
          </div>

          <div className="border-t border-uk-line" />

          {/* First-year generation — the only performance figure we can
              show without a price assumption. */}
          <div>
            <div className="text-xs text-uk-slate">Sản lượng điện năm đầu</div>
            <div className="mt-1 text-2xl font-cw-bold text-uk-navy tabular-nums">
              {formatKwh(metrics.annualGenerationKwh)}
            </div>
            <p className="mt-1 text-[10px] text-uk-slate font-cw-regular">
              Ước tính · sản lượng riêng theo vùng đang chờ xác nhận
            </p>
          </div>

          <div className="border-t border-uk-line" />

          {/* Investment / saving / payback are quote-only in Viet Nam. */}
          <div>
            <div className="text-xs text-uk-slate">Chi phí đầu tư & thời gian hoàn vốn</div>
            <div className="mt-1 text-xl font-cw-bold text-uk-teal-dark">
              Báo giá theo cấu hình
            </div>
            <p className="mt-1 text-[10px] text-uk-slate font-cw-regular">
              Giá bán và mức tiết kiệm được xác nhận sau khảo sát tại nhà.
            </p>
          </div>

          {/* CTAs */}
          <button
            type="button"
            onClick={onContactExpert}
            className="btn-gradient text-white px-6 py-3 rounded-full font-cw-bold text-sm mt-2"
          >
            Nhận báo giá
          </button>
          <p className="text-xs text-uk-slate text-center -mt-2">
            Đội ngũ của chúng tôi sẽ liên hệ để trao đổi về phương án của bạn.
          </p>

          <div className="pt-4 border-t border-uk-line flex items-start gap-2 text-xs text-uk-slate leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-uk-teal shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>
              Phương án của bạn đã được lưu an toàn.
              <br />
              Bạn có thể quay lại bất cứ lúc nào.
            </span>
          </div>
        </>
      )}
    </aside>
  )
}