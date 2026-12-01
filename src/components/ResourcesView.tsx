import React, { useMemo, useState } from 'react';
import { Bookmark, ExternalLink, Plus, Search, Trash2 } from 'lucide-react';
import { isValidHttpUrl } from '../shared/engine.ts';
import type { Course, Resource, ResourceType, Semester } from '../shared/types.ts';
import { EmptyState, ModalDialog } from './ui.tsx';

export function ResourcesView({
  semester,
  courses,
  resources,
  bookmarkedIds,
  onCreateResource,
  onDeleteResource,
  onToggleBookmark,
}: {
  semester: Semester;
  courses: Course[];
  resources: Resource[];
  bookmarkedIds: string[];
  onCreateResource: (body: {
    semester_id: string;
    course_id?: string | null;
    title: string;
    url: string;
    type: ResourceType;
    description: string;
  }) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
  onToggleBookmark: (resourceId: string) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ResourceType | 'bookmarked'>('all');
  const [courseFilter, setCourseFilter] = useState('all');
  const [addOpen, setAddOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('https://');
  const [type, setType] = useState<ResourceType>('notes');
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '');
  const [description, setDescription] = useState('');
  const [urlError, setUrlError] = useState('');
  const [saving, setSaving] = useState(false);

  const courseMap = new Map(courses.map((c) => [c.id, c]));
  const bookmarkSet = new Set(bookmarkedIds);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (courseFilter !== 'all' && r.course_id !== courseFilter) return false;
      if (typeFilter === 'bookmarked' && !bookmarkSet.has(r.id)) return false;
      if (typeFilter !== 'all' && typeFilter !== 'bookmarked' && r.type !== typeFilter) return false;
      if (
        q &&
        !r.title.toLowerCase().includes(q) &&
        !r.description.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [resources, courseFilter, typeFilter, query, bookmarkSet]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHttpUrl(url.trim())) {
      setUrlError('Please enter a valid http:// or https:// URL.');
      return;
    }
    setUrlError('');
    setSaving(true);
    try {
      await onCreateResource({
        semester_id: semester.id,
        course_id: courseId || null,
        title: title.trim(),
        url: url.trim(),
        type,
        description: description.trim(),
      });
      setTitle('');
      setUrl('https://');
      setDescription('');
      setAddOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-slate-100">
            Academic Resources
          </h1>
          <p className="text-sm text-[#64748B] dark:text-slate-400">
            Course-tagged reference links and personal bookmarks (seeded sample links + your saved URLs)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6155F5] px-4 py-2 text-sm font-medium text-white hover:bg-[#5044E5] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Resource
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, docs, practice sets..."
            className="w-full rounded-lg border border-slate-200 bg-transparent py-1.5 pr-3 pl-9 text-sm outline-none focus:border-[#6155F5] dark:border-slate-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(['all', 'bookmarked', 'notes', 'documentation', 'video', 'practice'] as const).map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white text-[#172033] shadow-xs dark:bg-slate-900 dark:text-slate-100'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              )
            )}
          </div>

          <select
            aria-label="Filter resources by course"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="all">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching resources"
          description="Try clearing filters or save a new verified HTTP(S) reference link."
          actionLabel="Add Resource"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((r) => {
            const course = r.course_id ? courseMap.get(r.course_id) : null;
            const isBookmarked = bookmarkSet.has(r.id);
            const safeHref = isValidHttpUrl(r.url) ? r.url : '#';
            return (
              <article
                key={r.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs text-[#64748B] dark:text-slate-400">
                      <span className="font-mono-nums font-semibold text-[#6155F5] dark:text-indigo-400">
                        {course ? course.code : 'General'}
                      </span>
                      <span className="mx-1.5" aria-hidden="true">
                        ·
                      </span>
                      <span className="capitalize">{r.type}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleBookmark(r.id)}
                        aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark resource'}
                        className={`rounded-lg p-1.5 ${
                          isBookmarked
                            ? 'text-[#6155F5]'
                            : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                        }`}
                      >
                        <Bookmark className={`h-4 w-4 ${isBookmarked ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteResource(r.id)}
                        aria-label={`Delete ${r.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-[#172033] dark:text-slate-100">
                    {r.title}
                  </h2>
                  <p className="mt-1 text-sm text-[#64748B] dark:text-slate-400">
                    {r.description || 'Saved study reference'}
                  </p>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6155F5] hover:underline dark:text-indigo-400"
                  >
                    Open Reference
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalDialog open={addOpen} title="Add Academic Resource" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium">
            Title
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Stanford CS161 Lecture Notes"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <label className="block text-xs font-medium">
            URL (http:// or https://)
            <input
              type="url"
              required
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (urlError) setUrlError('');
              }}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono-nums text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {urlError && <span className="mt-1 block text-xs text-[#B91C1C]">{urlError}</span>}
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium">
              Course
              <select
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">General</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium">
              Type
              <select
                value={type}
                onChange={(e) => setType(e.target.value as ResourceType)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="notes">Notes</option>
                <option value="documentation">Documentation</option>
                <option value="video">Video</option>
                <option value="practice">Practice</option>
                <option value="paper">Paper</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium">
            Description
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#6155F5] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Resource'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
