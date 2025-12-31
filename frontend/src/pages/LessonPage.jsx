import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { api } from '../lib/api.js'
import { getAuth } from '../lib/auth.js'

export default function LessonPage() {
  const { courseId, lessonId } = useParams()

  const auth = getAuth()
  const role = auth?.user?.role === 'teacher' ? 'teacher' : 'student'

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [course, setCourse] = useState(null)
  const [lessons, setLessons] = useState([])
  const [enrollment, setEnrollment] = useState(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError('')
      try {
        const res = await api.get(`/courses/${courseId}`)
        if (cancelled) return
        setCourse(res.data?.course || null)
        setLessons(res.data?.lessons || [])
        setEnrollment(res.data?.enrollment || null)
      } catch (e) {
        if (cancelled) return
        setError(e?.response?.data?.message || e?.message || 'Failed to load lesson')
        setCourse(null)
        setLessons([])
        setEnrollment(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [courseId])

  const lesson = useMemo(() => {
    return lessons.find((l) => String(l._id) === String(lessonId)) || null
  }, [lessons, lessonId])

  const index = useMemo(() => {
    return lessons.findIndex((l) => String(l._id) === String(lessonId))
  }, [lessons, lessonId])

  const prev = index > 0 ? lessons[index - 1] : null
  const next = index >= 0 && index < lessons.length - 1 ? lessons[index + 1] : null

  const completed = useMemo(() => {
    if (role !== 'student') return false
    const set = new Set((enrollment?.completedLessonIds || []).map((x) => String(x)))
    return set.has(String(lessonId))
  }, [enrollment, lessonId, role])

  async function toggleComplete() {
    if (role !== 'student') return
    setError('')
    setSaving(true)
    try {
      const res = await api.post(`/courses/${courseId}/progress/lessons/${lessonId}`, {
        completed: !completed,
      })
      setEnrollment(res.data?.enrollment || null)
    } catch (e) {
      setError(e?.response?.data?.message || e?.message || 'Failed to update progress')
    } finally {
      setSaving(false)
    }
  }

  if (!loading && !course) return <Navigate to="/404" replace />
  if (!loading && course && !lesson) return <Navigate to={`/courses/${courseId}`} replace />

  return (
    <div className="page">
      <header className="pageHeader">
        <div className="headerRow">
          <div>
            <h1 className="title">{loading ? 'Loading…' : lesson?.title}</h1>
            <p className="subtitle">{course?.title} • {lesson?.duration || '—'}</p>
          </div>
          <Link className="primary outline" to={`/courses/${courseId}`}>
            Back
          </Link>
        </div>
      </header>

      <section className="card">
        <div className="lessonBody">
          {error ? <div className="notice">{error}</div> : null}
          <div className="lessonBadge">
            Lesson {Math.max(0, index) + 1} of {lessons.length || 0}
          </div>
          <p className="lessonText">{loading ? 'Loading content…' : lesson?.content}</p>

          <div className="buttonRow" style={{ marginTop: 16 }}>
            {role === 'student' ? (
              <button
                type="button"
                className={completed ? 'primary outline' : 'primary'}
                onClick={toggleComplete}
                disabled={loading || saving || !enrollment}
              >
                {saving
                  ? 'Saving…'
                  : !enrollment
                    ? 'Enroll to track progress'
                    : completed
                      ? 'Mark as incomplete'
                      : 'Mark as complete'}
              </button>
            ) : (
              <button type="button" className="primary outline" disabled>
                Teacher preview
              </button>
            )}
            {next ? (
              <Link className="primary" to={`/courses/${courseId}/lesson/${next._id}`}>
                Next lesson
              </Link>
            ) : (
              <Link className="primary" to={`/courses/${courseId}`}>
                Finish
              </Link>
            )}
          </div>

          <div className="lessonNav">
            {prev ? (
              <Link className="link" to={`/courses/${courseId}/lesson/${prev._id}`}>
                ← {prev.title}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link className="link" to={`/courses/${courseId}/lesson/${next._id}`}>
                {next.title} →
              </Link>
            ) : (
              <span />
            )}
          </div>
        </div>
      </section>

      <section className="section" aria-label="Up next">
        <div className="sectionHeader">
          <h2 className="sectionTitle">All lessons</h2>
          <div className="sectionSubtitle">Jump to any lesson quickly.</div>
        </div>
        <div className="syllabus">
          {lessons.map((l, idx) => (
            <Link
              key={l._id}
              to={`/courses/${courseId}/lesson/${l._id}`}
              className={String(l._id) === String(lessonId) ? 'syllabusRow active' : 'syllabusRow'}
            >
              <div className="syllabusLeft">
                <div className="syllabusIndex">{idx + 1}</div>
                <div>
                  <div className="syllabusTitle">{l.title}</div>
                  <div className="syllabusSub">{l.duration}</div>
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
