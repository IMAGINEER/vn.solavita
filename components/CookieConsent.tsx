'use client'

import { useEffect, useState } from 'react'
import { PRIVACY_POLICY_VERSION } from '@/lib/privacy'

const STORAGE_KEY = 'cookie_consent'
const CONSENT_VERSION = PRIVACY_POLICY_VERSION

export interface ConsentState {
  /** always true — strictly necessary cookies can't be opted out of */
  necessary: true
  analytics: boolean
  marketing: boolean
}

/**
 * Event name for the same-tab consent broadcast.
 *
 * Consumed by `GoogleAnalyticsConsent` (and any future consent-gated
 * third party) so they can react to a banner click with zero polling.
 * The `storage` event covers the cross-tab case but does NOT fire on
 * the originating tab, which is why this CustomEvent exists.
 */
export const CONSENT_CHANGE_EVENT = 'solavita:consent-change'

/**
 * Fired by any "Cài đặt cookie" button to reopen the preferences panel
 * after the banner has already been dismissed. Keeping this as an event
 * means the footer and the cookie policy page don't need a shared React
 * context just to talk to the banner.
 */
export const OPEN_COOKIE_SETTINGS_EVENT = 'solavita:open-cookie-settings'

declare global {
  interface WindowEventMap {
    'solavita:consent-change': CustomEvent<ConsentState>
    'solavita:open-cookie-settings': CustomEvent<void>
  }
}

function persist(next: ConsentState, value: 'accepted' | 'rejected' | 'custom') {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      value,
      analytics: next.analytics,
      marketing: next.marketing,
      version: CONSENT_VERSION,
      updatedAt: new Date().toISOString(),
    })
  )
  window.dispatchEvent(
    new CustomEvent<ConsentState>(CONSENT_CHANGE_EVENT, { detail: next })
  )
}

function readStoredConsent(): ConsentState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ConsentState>
    return {
      necessary: true,
      analytics: Boolean(parsed.analytics),
      marketing: Boolean(parsed.marketing),
    }
  } catch {
    // Legacy plain-string shape: "accepted" opted into analytics.
    try {
      const legacy = window.localStorage.getItem(STORAGE_KEY)
      if (legacy === 'accepted') {
        return { necessary: true, analytics: true, marketing: false }
      }
      if (legacy === 'rejected') {
        return { necessary: true, analytics: false, marketing: false }
      }
    } catch {
      /* storage blocked */
    }
    return null
  }
}

/**
 * Delete GA cookies when analytics consent is withdrawn. Unloading the
 * gtag component is not enough: the browser keeps `_ga` / `_ga_<ID>`
 * until they expire, and they would be sent on the next page load if the
 * visitor opts back in without clearing them.
 */
function clearAnalyticsCookies() {
  if (typeof document === 'undefined') return
  const host = window.location.hostname
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0]?.trim())
    .filter(Boolean)

  for (const name of names) {
    if (name !== '_ga' && !name.startsWith('_ga_')) continue
    document.cookie = `${name}=; Max-Age=0; path=/`
    document.cookie = `${name}=; Max-Age=0; path=/; domain=${host}`
    document.cookie = `${name}=; Max-Age=0; path=/; domain=.${host}`
  }
}

/** Open the preferences panel from anywhere (footer / cookie policy). */
export function openCookieSettings() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(OPEN_COOKIE_SETTINGS_EVENT))
}

/**
 * A small button that reopens the preferences panel. Rendered in the
 * footer and on /cookies so consent can be withdrawn as easily as it
 * was given.
 */
export function CookieSettingsButton({ className, children }: {
  className?: string
  children?: React.ReactNode
}) {
  return (
    <button type="button" onClick={openCookieSettings} className={className}>
      {children ?? 'Cài đặt cookie'}
    </button>
  )
}

/**
 * First-visit cookie consent banner with granular preferences.
 *
 * Behaviour:
 *   - No stored decision → show the banner.
 *   - Accept all → analytics + marketing true.
 *   - Reject all → both false.
 *   - Customise → checkbox panel; only the chosen categories are on.
 *   - After a decision, the banner stays hidden; `openCookieSettings()`
 *     reopens the panel so consent can be reviewed or withdrawn.
 *   - Turning analytics OFF clears GA cookies and reloads the page so
 *     the gtag script is actually unloaded (React unmount alone leaves
 *     the loaded script in the document).
 */
export default function CookieConsent() {
  const [isVisible, setIsVisible] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [analytics, setAnalytics] = useState(false)
  const [marketing, setMarketing] = useState(false)

  useEffect(() => {
    const stored = readStoredConsent()
    if (!stored) {
      setIsVisible(true)
      return
    }
    setAnalytics(stored.analytics)
    setMarketing(stored.marketing)
  }, [])

  useEffect(() => {
    const open = () => {
      const stored = readStoredConsent()
      if (stored) {
        setAnalytics(stored.analytics)
        setMarketing(stored.marketing)
      }
      setShowDetails(true)
      setIsVisible(true)
    }
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, open)
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, open)
  }, [])

  function save(next: ConsentState, value: 'accepted' | 'rejected' | 'custom') {
    const wasAnalytics = readStoredConsent()?.analytics === true
    persist(next, value)
    setIsVisible(false)
    setShowDetails(false)

    if (wasAnalytics && !next.analytics) {
      // Unload gtag for real; the component only unmounts after reload.
      clearAnalyticsCookies()
      window.location.reload()
    }
  }

  function handleAccept() {
    save({ necessary: true, analytics: true, marketing: true }, 'accepted')
  }

  function handleReject() {
    save({ necessary: true, analytics: false, marketing: false }, 'rejected')
  }

  function handleSavePreferences() {
    save({ necessary: true, analytics, marketing }, 'custom')
  }

  if (!isVisible) return null

  return (
    <div className="fixed bottom-0 left-0 right-0 z-[9999] p-4">
      <div className="max-w-7xl mx-auto bg-white border border-uk-line rounded-xl p-4 md:p-6 shadow-2xl">
        <div className="flex flex-col gap-4">
          <div className="text-center md:text-left">
            <p className="text-sm text-uk-navy font-cw-regular leading-relaxed">
              Trang dùng cookie cần thiết để hoạt động và cookie tùy chọn cho
              phân tích, tiếp thị. Bạn có thể chấp nhận, từ chối hoặc tự chọn
              từng loại; xem chi tiết trong{' '}
              <a
                href="/cookies/"
                rel="noopener noreferrer"
                className="text-uk-teal hover:text-uk-teal-dark transition-colors"
              >
                Chính sách cookie
              </a>
              .
            </p>
          </div>

          {showDetails && (
            <div className="rounded-xl border border-uk-line bg-uk-teal-soft/30 p-4 space-y-3">
              <label className="flex items-start gap-3 opacity-70">
                <input
                  type="checkbox"
                  checked
                  disabled
                  className="mt-0.5 w-4 h-4 rounded border-uk-line text-uk-teal"
                />
                <span className="text-sm text-uk-navy">
                  <strong>Cookie cần thiết</strong> — luôn bật để trang hoạt
                  động và ghi nhớ lựa chọn của bạn.
                </span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={analytics}
                  onChange={(e) => setAnalytics(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-uk-line text-uk-teal focus:ring-uk-teal"
                />
                <span className="text-sm text-uk-navy">
                  <strong>Phân tích</strong> — Google Analytics 4 giúp chúng
                  tôi hiểu cách trang được sử dụng. Chỉ tải sau khi bạn đồng ý.
                </span>
              </label>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-uk-line text-uk-teal focus:ring-uk-teal"
                />
                <span className="text-sm text-uk-navy">
                  <strong>Tiếp thị</strong> — hiện chưa dùng. Khi bật Pixel
                  trong tương lai, lựa chọn này sẽ kiểm soát công cụ đó.
                </span>
              </label>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 sm:justify-end">
            {showDetails ? (
              <>
                <button
                  type="button"
                  onClick={handleReject}
                  className="px-5 py-2.5 rounded-full text-sm font-cw-bold text-uk-slate border border-uk-line hover:bg-uk-teal-soft transition-all"
                >
                  Từ chối tất cả
                </button>
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="px-5 py-2.5 rounded-full text-sm font-cw-bold text-white bg-uk-teal hover:bg-uk-teal-dark transition-all"
                >
                  Lưu lựa chọn
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleReject}
                  className="px-5 py-2.5 rounded-full text-sm font-cw-bold text-uk-slate border border-uk-line hover:bg-uk-teal-soft transition-all"
                >
                  Từ chối
                </button>
                <button
                  type="button"
                  onClick={() => setShowDetails(true)}
                  className="px-5 py-2.5 rounded-full text-sm font-cw-bold text-uk-slate border border-uk-line hover:bg-uk-teal-soft transition-all"
                >
                  Tùy chỉnh
                </button>
                <button
                  type="button"
                  onClick={handleAccept}
                  className="px-5 py-2.5 rounded-full text-sm font-cw-bold text-white bg-uk-teal hover:bg-uk-teal-dark transition-all"
                >
                  Chấp nhận tất cả
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}