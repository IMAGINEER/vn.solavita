// /admin/blog/tags - manage free-form tags.

import { requireFullAdmin } from '@/lib/auth'
import { getTags } from '@/lib/data/blog'
import { TagsManager } from './TagsManager'
import { ButtonLink } from '@/components/ui/button-link'

export const dynamic = 'force-dynamic'

export default async function AdminTagsPage() {
  await requireFullAdmin()
  const tags = await getTags()

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-cw-bold text-uk-navy">博客标签</h1>
          <p className="mt-1 text-sm text-uk-slate">
            标签可跨分类使用：同一标签可出现在多个不同分类中。
          </p>
        </div>
        <ButtonLink href="/admin/blog" variant="ghost">
          ← 文章
        </ButtonLink>
      </div>

      <TagsManager tags={tags} />
    </div>
  )
}
