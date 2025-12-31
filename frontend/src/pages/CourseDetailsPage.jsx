import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { getAuth } from '../lib/auth.js'
import { api } from '../lib/api.js'

export default function CourseDetailsPage() {
  const { courseId } = useParams()
  const auth = getAuth()
  const role = auth?.user?.role === 'teacher' ? 'teacher' : 'student'

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [course, setCourse] = useState(null)
  const [lessons, setLessons] = useState([])
  const [enrollment, setEnrollment] = useState(null)

  const [saving, setSaving] = useState(false)
  const [lessonSaving, setLessonSaving] = useState(false)
  const [lessonError, setLessonError] = useState('')
  const [lessonForm, setLessonForm] = useState(() => ({
    order: 1,
    title: '',
    duration: '',
    content: '',
    isPublished: true,
  }))

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await api.get(`/courses/${courseId}`)
      setCourse(res.data?.course || null)
      setLessons(res.data?.lessons || [])
      setEnrollment(res.data?.enrollment || null)

      // Keep lesson order suggestion in sync
      setLessonForm((prev) => ({
        ...prev,
        order: Math.max(1, (res.data?.lessons || []).length + 1),
      }))
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Failed to load course')
      setCourse(null)
      setLessons([])
      setEnrollment(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId])

  const progress = useMemo(() => {
    if (role !== 'student') return { completed: 0, total: lessons.length }
    const completed = (enrollment?.completedLessonIds || []).length
    const total = lessons.length
    return { completed, total }
  }, [enrollment, lessons.length, role])

  const percent = useMemo(() => {
    return progress.total > 0 ? Math.round((progress.completed / progress.total) * 100) : 0
  }, [progress.completed, progress.total])

  const firstLesson = lessons[0]

  async function enroll() {
    setError('')
    try {
      await api.post(`/courses/${courseId}/enroll`)
      await load()
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Enroll failed')
    }
  }

  async function togglePublish(nextValue) {
    if (role !== 'teacher') return
    setError('')
    setSaving(true)
    try {
      await api.patch(`/courses/${courseId}`, { isPublished: Boolean(nextValue) })
      await load()
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Failed to update course')
    } finally {
      setSaving(false)
    }
  }

  function setLessonField(field, value) {
    setLessonForm((prev) => ({ ...prev, [field]: value }))
  }

  async function addLesson(e) {
    e.preventDefault()
    if (role !== 'teacher') return
    setLessonError('')

    const title = lessonForm.title.trim()
    if (title.length < 2) {
      setLessonError('Lesson title must be at least 2 characters.')
      return
    }

    setLessonSaving(true)
    try {
      await api.post(`/courses/${courseId}/lessons`, {
        order: Number(lessonForm.order),
        title,
        duration: lessonForm.duration.trim(),
        content: lessonForm.content.trim(),
        isPublished: Boolean(lessonForm.isPublished),
      })

      setLessonForm((prev) => ({
        ...prev,
        title: '',
        duration: '',
        content: '',
        order: Math.max(1, lessons.length + 2),
      }))
      await load()
    } catch (e2) {
      setLessonError(e2?.response?.data?.message || e2?.message || 'Failed to add lesson')
    } finally {
      setLessonSaving(false)
    }
  }

  // If the API says "not found" or we failed to load and have no course, go to 404.
  if (!loading && !course) return <Navigate to="/404" replace />

  // Initial load: avoid dereferencing `course` before it exists.
  const courseTitle = course?.title || (loading ? 'Loading course…' : 'Course')
  const courseSubtitle = course?.subtitle || ''

  return (
    <div className="page">
      <header className="pageHeader">
        <div className="headerRow">
          <div>
            <h1 className="title">{courseTitle}</h1>
            <p className="subtitle">{courseSubtitle}</p>
          </div>
          <Link className="primary outline" to="/courses">
            Back to Courses
          </Link>
        </div>
      </header>

      <section className="card">
        {error ? <div className="notice">{error}</div> : null}
        <div className="courseMeta">
          <div>
            <div className="cardKicker">{role === 'teacher' ? 'Instructor view' : 'Student view'}</div>
            <div className="courseAbout">{course?.about || '—'}</div>
          </div>

          <div className="progressBox" aria-label="Progress">
            <div className="progressLabel">Progress</div>
            <div className="progressValue">
              {progress.completed}/{progress.total} ({percent}%)
            </div>
            <div className="progressTrack" aria-hidden="true">
              <div className="progressFill" style={{ width: `${percent}%` }} />
            </div>
          </div>
        </div>

        <div style={{ marginTop: 16 }}>
          {loading ? (
            <button className="primary" type="button" disabled>
              Loading…
            </button>
          ) : !firstLesson ? (
            <button className="primary" type="button" disabled>
              No lessons yet
            </button>
          ) : role === 'student' && !enrollment ? (
            <button className="primary" type="button" onClick={enroll}>
              Enroll
            </button>
          ) : (
            <Link className="primary" to={`/courses/${courseId}/lesson/${firstLesson._id}`}>
              {role === 'teacher' ? 'Preview lessons' : 'Start learning'}
            </Link>
          )}
        </div>
      </section>

      {role === 'teacher' ? (
        <section className="card" aria-label="Teacher tools" style={{ marginTop: 16 }}>
          <div className="cardTitle">Teacher tools</div>

          <div className="buttonRow" style={{ marginTop: 12 }}>
            <button
              type="button"
              className={course?.isPublished ? 'primary outline' : 'primary'}
              onClick={() => togglePublish(false)}
              disabled={saving || loading}
            >
              {saving && !course?.isPublished ? 'Saving…' : 'Set draft'}
            </button>
            <button
              type="button"
              className={course?.isPublished ? 'primary' : 'primary outline'}
              onClick={() => togglePublish(true)}
              disabled={saving || loading}
            >
              {saving && course?.isPublished ? 'Saving…' : 'Publish'}
            </button>
            <div className="pill" style={{ display: 'inline-flex' }}>
              {course?.isPublished ? 'Published' : 'Draft'}
            </div>
          </div>

          <div style={{ marginTop: 16 }}>
            <div className="cardTitle" style={{ fontSize: 16 }}>Add lesson</div>
            {lessonError ? <div className="notice">{lessonError}</div> : null}
            <form className="form" onSubmit={addLesson}>
              <div className="field">
                <label className="label" htmlFor="lessonOrder">Order</label>
                <input
                  id="lessonOrder"
                  className="input"
                  inputMode="numeric"
                  value={String(lessonForm.order)}
                  onChange={(e) => setLessonField('order', Number(e.target.value || 1))}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="lessonTitle">Title</label>
                <input
                  id="lessonTitle"
                  className="input"
                  value={lessonForm.title}
                  onChange={(e) => setLessonField('title', e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="lessonDuration">Duration</label>
                <input
                  id="lessonDuration"
                  className="input"
                  value={lessonForm.duration}
                  onChange={(e) => setLessonField('duration', e.target.value)}
                  placeholder="e.g. 8 min"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="lessonContent">Content</label>
                <textarea
                  id="lessonContent"
                  className="input"
                  rows={5}
                  value={lessonForm.content}
                  onChange={(e) => setLessonField('content', e.target.value)}
                />
              </div>

              <div className="buttonRow">
                <button
                  type="button"
                  className={lessonForm.isPublished ? 'primary outline' : 'primary'}
                  onClick={() => setLessonField('isPublished', false)}
                  disabled={lessonSaving}
                >
                  Save as draft
                </button>
                <button
                  type="button"
                  className={lessonForm.isPublished ? 'primary' : 'primary outline'}
                  onClick={() => setLessonField('isPublished', true)}
                  disabled={lessonSaving}
                >
                  Publish
                </button>
                <button className="primary" type="submit" disabled={lessonSaving}>
                  {lessonSaving ? 'Adding…' : 'Add lesson'}
                </button>
              </div>
            </form>
          </div>
        </section>
      ) : null}

      <section className="section" aria-label="Syllabus">
        <div className="sectionHeader">
          <h2 className="sectionTitle">Syllabus</h2>
          <div className="sectionSubtitle">Lessons included in this course.</div>
        </div>

        <div className="syllabus">
          {loading ? (
            <div className="notice">Loading lessons…</div>
          ) : lessons.length === 0 ? (
            <div className="notice">No lessons available yet.</div>
          ) : lessons.map((lesson, idx) => (
            <Link
              key={lesson._id}
              to={`/courses/${courseId}/lesson/${lesson._id}`}
              className="syllabusRow"
            >
              <div className="syllabusLeft">
                <div className="syllabusIndex">{idx + 1}</div>
                <div>
                  <div className="syllabusTitle">{lesson.title}</div>
                  <div className="syllabusSub">{lesson.duration}</div>
                </div>
              </div>
              <div className="syllabusRight">Open</div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
