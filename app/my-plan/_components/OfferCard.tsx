'use client'

import ContactSuccessCard from './ContactSuccessCard'

interface OfferCardProps {
  onContactExpert: () => void
  /** When true, the offer/CTA swap for an inline success card. */
  submitted?: boolean
  /** Optional "← Back to plan" reset action shown on the success card. */
  onBackToPlan?: () => void
}

/**
 * Quote request band + "Talk to an expert" CTA.
 *
 * Giá không công bố trên site Việt Nam: mỗi hệ thống được báo giá riêng
 * theo cấu hình thực tế sau khảo sát tại nhà, nên band này chỉ giải thích
 * cách nhận báo giá và mở CTA — không có con số tiền nào.
 *
 * After `submitted` flips true, the entire body is replaced by
 * `<ContactSuccessCard />` - the container's background / border stay
 * so the section still looks like part of the layout.
 */
export default function OfferCard({
  onContactExpert,
  submitted,
  onBackToPlan,
}: OfferCardProps) {
  return (
    <section className="rounded-2xl p-6 bg-uk-teal-soft/40 border border-uk-teal/30 flex flex-col lg:flex-row gap-6 lg:items-end lg:justify-between">
      {submitted ? (
        <ContactSuccessCard onBackToPlan={onBackToPlan} />
      ) : (
        <>
          <div className="flex-1">
            <div className="text-xs font-cw-bold text-uk-emerald uppercase tracking-wider">
              Báo giá theo cấu hình
            </div>
            <div className="mt-1 text-2xl md:text-3xl font-cw-bold text-uk-navy">
              Giá được lập riêng cho ngôi nhà của bạn
            </div>
            <p className="mt-2 max-w-xl text-sm text-uk-slate leading-relaxed">
              Khảo sát tại nhà xác nhận mái, tải trọng và vị trí lắp đặt, sau đó
              đội ngũ gửi báo giá chi tiết cho đúng cấu hình cùng mức tiết kiệm
              và thời gian hoàn vốn dự kiến.
            </p>
          </div>

          <button
            type="button"
            onClick={onContactExpert}
            className="btn-gradient text-white px-8 py-4 rounded-full font-cw-bold text-base w-full lg:w-auto whitespace-nowrap"
          >
            Nhận báo giá
          </button>
        </>
      )}
    </section>
  )
}