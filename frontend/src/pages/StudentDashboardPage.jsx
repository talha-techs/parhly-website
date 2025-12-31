import { Link, useNavigate } from 'react-router-dom'
import { clearAuth, getAuth } from '../lib/auth.js'

export default function StudentDashboardPage() {
  const navigate = useNavigate()
  const auth = getAuth()
  const displayName = auth?.user?.name?.trim() || auth?.user?.email || 'Student'

  function logout() {
    clearAuth()
    navigate('/', { replace: true })
  }

  return (
    <div className="page">
      <header className="pageHeader">
        <div className="headerRow">
          <div>
            <h1 className="title">Student Dashboard</h1>
            <p className="subtitle">Welcome, {displayName}.</p>
          </div>
          <button type="button" className="primary outline" onClick={logout}>
            Logout
          </button>
        </div>
      </header>

      <section className="card">
        <div className="cardTitle">Quick actions</div>
        <div className="buttonRow">
          <Link className="primary" to="/courses">
            Browse courses
          </Link>
        </div>
        <div className="notice" style={{ marginTop: 12 }}>
          You’re logged in with JWT (sessionStorage).
        </div>
      </section>

      <section className="section" aria-label="Overview">
        <div className="sectionHeader">
          <h2 className="sectionTitle">Your overview</h2>
          <div className="sectionSubtitle">These will be driven by real data later.</div>
        </div>
        <div className="statGrid">
          <div className="statCard">
            <div className="statLabel">Enrolled</div>
            <div className="statValue">0</div>
          </div>
          <div className="statCard">
            <div className="statLabel">In progress</div>
            <div className="statValue">0</div>
          </div>
          <div className="statCard">
            <div className="statLabel">Completed</div>
            <div className="statValue">0</div>
          </div>
        </div>
      </section>
    </div>
  )
}
