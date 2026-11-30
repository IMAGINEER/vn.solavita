'use client'

import { Check, Star } from 'lucide-react'
import { PLANS, type PlanId } from '../_lib/calc'

interface CustomiseCardProps {
  selectedPlanId: PlanId
  recommendedPlanId: PlanId
  onSelectPlan: (id: PlanId) => void
}

/**
 * 6-plan selector.
 *
 * Plan selection is the **only** way to change the system's hardware
 * configuration - Solar panels, Battery and Inverter are not
 * independently adjustable. Switching plans swaps the whole bundle
 * (PV size + battery + inverter) at once.
 *
 * Giá không hiển thị trên site Việt Nam: mỗi hệ thống được báo giá
 * theo cấu hình sau khảo sát. Bảng chọn gói chỉ trình bày phần cứng
 * để người dùng so sánh phương án, không kèm con số tiền.
 */
export default function CustomiseCard({
  selectedPlanId,
  recommendedPlanId,
  onSelectPlan,
}: CustomiseCardProps) {
  return (
    <section className="rounded-2xl p-6 bg-white border border-uk-line">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-xl md:text-2xl font-cw-bold text-uk-navy">
            Chọn gói của bạn
          </h2>
          <p className="text-sm text-uk-slate mt-1">
            Chọn một trong sáu gói có sẵn. Mỗi gói kết hợp một hệ thống điện
            mặt trời, pin lưu trữ và bộ biến tần cố định — các thành phần được
            đóng gói cùng nhau nên toàn bộ cấu hình thay đổi đồng thời. Giá và
            thời gian hoàn vốn được báo theo cấu hình thực tế sau khảo sát.
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {PLANS.map((plan) => {
          const isSelected = plan.id === selectedPlanId
          const isRecommended = plan.id === recommendedPlanId
          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => onSelectPlan(plan.id)}
              className={
                'relative text-left rounded-2xl p-5 border-2 transition-all duration-200 ' +
                (isSelected
                  ? 'border-uk-teal bg-uk-teal-soft/50 shadow-md scale-[1.01]'
                  : 'border-uk-line bg-white hover:border-uk-teal/60 hover:-translate-y-0.5 hover:shadow-md')
              }
            >
              {isRecommended && (
                <span className="absolute -top-2.5 left-4 inline-flex items-center gap-1 bg-uk-emerald text-white text-[10px] font-cw-bold tracking-wider rounded-full px-2 py-0.5 whitespace-nowrap">
                  <Star className="w-2.5 h-2.5" strokeWidth={3} />
                  Đề xuất cho nhà bạn
                </span>
              )}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-base font-cw-bold text-uk-navy">
                    {plan.name}
                  </div>
                  <div className="text-xs text-uk-slate mt-0.5">
                    {plan.subtitle}
                  </div>
                </div>
                {isSelected && (
                  <span className="shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full bg-uk-teal text-white">
                    <Check className="w-3.5 h-3.5" strokeWidth={3} />
                  </span>
                )}
              </div>

              <div className="mt-4 space-y-1 text-sm text-uk-slate tabular-nums">
                <div className="flex justify-between">
                  <span>Điện mặt trời</span>
                  <span className="font-cw-bold text-uk-navy">
                    {plan.kwpLabel ?? `${plan.panels} kWp`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Pin lưu trữ</span>
                  <span className="font-cw-bold text-uk-navy">
                    {plan.batteryKwh > 0 ? `${plan.batteryKwh} kWh` : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Bộ biến tần</span>
                  <span className="font-cw-bold text-uk-navy">
                    {plan.inverterLabel ?? `${plan.inverterKw} kW`}
                  </span>
                </div>
              </div>

              {/* Giá bán không công bố trên site Việt Nam — báo giá theo
                  cấu hình sau khảo sát. */}
              <div className="mt-4 pt-3 border-t border-uk-line flex items-baseline justify-between">
                <span className="text-xs text-uk-slate">Giá gói</span>
                <span className="text-sm font-cw-bold text-uk-teal-dark">
                  Báo giá theo cấu hình
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </section>
  )
}