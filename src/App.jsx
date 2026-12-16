import { useState, useEffect } from 'react'
import './App.css'
import { supabase, isConfigured } from './supabaseClient'

/* =====================================================================
   ArtConnect – connected to a real Supabase backend
   ---------------------------------------------------------------------
   - Login / signup: Supabase Auth (passwords are hashed by Supabase)
   - Data: Supabase Postgres tables (see supabase/schema.sql)
   - Security: Row Level Security rules in the database decide who can
     read/write what. The admin role is set in the `profiles` table.
   - Still NOT included: real payments, emails, image uploads.
   ===================================================================== */

const PRODUCT_TYPES = [
  'Resin Art',
  'Handmade Jewellery',
  'Keychains',
  'Bookmarks',
  'Paintings',
  'Sketches',
  'Handmade Crafts',
  'Customized Gifts',
  'Customized Frames'
]

/* ------------------------------ helpers ------------------------------ */

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-IN') : '')
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN') : '')
const emailOk = (value) => /^\S+@\S+\.\S+$/.test(value)

// Convert database rows (snake_case) into the shapes the UI uses
const mapCreator = (c) => ({
  id: c.id,
  userId: c.user_id,
  name: c.name,
  city: c.city,
  category: c.category,
  skills: c.skills,
  bio: c.bio,
  portfolio: c.portfolio,
  services: c.services || [],
  emoji: c.emoji || '🌟'
})
const mapClass = (c) => ({
  id: c.id,
  creatorId: c.creator_id,
  title: c.title,
  description: c.description,
  fee: Number(c.fee),
  schedule: c.schedule,
  level: c.level,
  mode: c.mode,
  emoji: c.emoji || '🎓',
  hidden: c.hidden
})
const mapProduct = (p) => ({
  id: p.id,
  creatorId: p.creator_id,
  name: p.name,
  type: p.type,
  description: p.description,
  price: Number(p.price),
  emoji: p.emoji || '🛍️',
  hidden: p.hidden
})
const mapCollab = (c) => ({
  id: c.id,
  ownerId: c.owner_id,
  owner: c.owner_name,
  title: c.title,
  description: c.description,
  skills: c.skills || [],
  status: c.status
})
const mapApplication = (a) => ({
  id: a.id,
  userId: a.user_id,
  fullName: a.full_name,
  contactEmail: a.contact_email,
  city: a.city,
  category: a.category,
  skills: a.skills,
  bio: a.bio,
  portfolio: a.portfolio,
  services: a.services || [],
  status: a.status,
  date: fmtDate(a.created_at)
})
const mapEnrollment = (e) => ({
  id: e.id,
  userId: e.user_id,
  classId: e.class_id,
  title: e.title,
  fee: Number(e.fee),
  name: e.name,
  status: e.status,
  date: fmtDate(e.created_at)
})
const mapOrder = (o) => ({
  id: o.id,
  userId: o.user_id,
  productId: o.product_id,
  productName: o.product_name,
  price: Number(o.price),
  quantity: o.quantity,
  note: o.note,
  name: o.name,
  status: o.status,
  date: fmtDate(o.created_at)
})
const mapCollabRequest = (r) => ({
  id: r.id,
  userId: r.user_id,
  collabId: r.collab_id,
  title: r.title,
  message: r.message,
  name: r.name,
  status: r.status,
  date: fmtDate(r.created_at)
})
const mapProfile = (p) => ({
  id: p.id,
  fullName: p.full_name,
  email: p.email,
  city: p.city || '',
  bio: p.bio || '',
  role: p.role,
  suspended: p.suspended,
  joined: fmtDate(p.created_at)
})
const mapReport = (r) => ({
  id: r.id,
  targetType: r.target_type,
  targetName: r.target_name,
  reason: r.reason,
  by: r.by_name,
  status: r.status,
  date: fmtDate(r.created_at)
})

/* --------------------------- small components --------------------------- */

function Modal({ onClose, children, wide }) {
  return (
    <div className="auth-overlay" onClick={onClose}>
      <div
        className={`auth-box ${wide ? 'modal-wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <button className="auth-close" onClick={onClose} aria-label="Close">
          ×
        </button>
        {children}
      </div>
    </div>
  )
}

function SectionHeader({ tag, title, subtitle }) {
  return (
    <div className="section-header">
      <p className="tagline">{tag}</p>
      <h2>{title}</h2>
      {subtitle && <p className="section-subtitle">{subtitle}</p>}
    </div>
  )
}

function StatusBadge({ status }) {
  return (
    <span className={`status-badge status-${String(status).toLowerCase()}`}>
      {status}
    </span>
  )
}

function CreatorCard({ creator, isFav, onView, onFav }) {
  return (
    <div className="creator-card">
      <div className="creator-avatar">{creator.emoji}</div>
      <h3>{creator.name}</h3>
      <p>{creator.category}</p>
      <span>📍 {creator.city}</span>
      <div className="card-actions">
        <button onClick={() => onView(creator)}>View Profile</button>
        <button className="fav-btn" onClick={() => onFav(creator.id)}>
          {isFav ? '♥ Saved' : '♡ Save'}
        </button>
      </div>
    </div>
  )
}

function ClassCard({ cls, creatorName, onView }) {
  return (
    <div className="item-card">
      <div className="item-image">{cls.emoji}</div>
      <h3>{cls.title}</h3>
      <p className="item-meta">By {creatorName}</p>
      <p>{cls.description}</p>
      <div className="tag-row">
        <span>{cls.level}</span>
        <span>{cls.mode}</span>
        <span>₹{cls.fee}</span>
      </div>
      <button className="card-btn" onClick={() => onView(cls)}>
        View Details
      </button>
    </div>
  )
}

function ProductCard({ product, creatorName, onView }) {
  return (
    <div className="item-card">
      <div className="item-image">{product.emoji}</div>
      <h3>{product.name}</h3>
      <p className="item-meta">
        {product.type} • by {creatorName}
      </p>
      <p>{product.description}</p>
      <div className="tag-row">
        <span>₹{product.price}</span>
      </div>
      <button className="card-btn" onClick={() => onView(product)}>
        View Details
      </button>
    </div>
  )
}

function CollabCard({ collab, onRequest }) {
  return (
    <div className="item-card">
      <div className="item-image">🤝</div>
      <h3>{collab.title}</h3>
      <p className="item-meta">
        Posted by {collab.owner} • {collab.status}
      </p>
      <p>{collab.description}</p>
      <div className="tag-row">
        {collab.skills.map((skill) => (
          <span key={skill}>{skill}</span>
        ))}
      </div>
      <button className="card-btn" onClick={() => onRequest(collab)}>
        Request Collaboration
      </button>
    </div>
  )
}

/* ================================ APP ================================ */

function App() {
  // ---- navigation / UI ----
  const [view, setView] = useState('home')
  const [menuOpen, setMenuOpen] = useState(false)
  const [modal, setModal] = useState(null)
  const [toast, setToast] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [dashTab, setDashTab] = useState('profile')
  const [adminTab, setAdminTab] = useState('applications')

  // ---- filters ----
  const [selectedCategory, setSelectedCategory] = useState('')
  const [creatorSearch, setCreatorSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState('All')
  const [modeFilter, setModeFilter] = useState('All')
  const [productFilter, setProductFilter] = useState('All')

  // ---- auth ----
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [dataLoaded, setDataLoaded] = useState(false)
  const [profile, setProfile] = useState(null)

  // ---- data from Supabase ----
  const [categories, setCategories] = useState([])
  const [creators, setCreators] = useState([])
  const [classes, setClasses] = useState([])
  const [products, setProducts] = useState([])
  const [collabs, setCollabs] = useState([])
  const [applications, setApplications] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [orders, setOrders] = useState([])
  const [collabRequests, setCollabRequests] = useState([])
  const [favIds, setFavIds] = useState([])
  const [allProfiles, setAllProfiles] = useState([])
  const [reports, setReports] = useState([])
  const [activity, setActivity] = useState([])
  const [messages, setMessages] = useState([])

  const userId = session?.user?.id || null

  /* ------------------------------ load data ------------------------------ */

  const refresh = async () => {
    if (!isConfigured) return

    const get = async (query) => {
      const { data, error } = await query
      if (error) {
        console.error('Supabase error:', error.message)
        return []
      }
      return data || []
    }

    const [cats, crs, cls, prs, cbs] = await Promise.all([
      get(supabase.from('categories').select('*').order('id')),
      get(supabase.from('creators').select('*').order('created_at')),
      get(supabase.from('classes').select('*').order('created_at')),
      get(supabase.from('products').select('*').order('created_at')),
      get(supabase.from('collabs').select('*').order('created_at', { ascending: false }))
    ])
    setCategories(cats.map((c) => ({ name: c.name, icon: c.icon })))
    setCreators(crs.map(mapCreator))
    setClasses(cls.map(mapClass))
    setProducts(prs.map(mapProduct))
    setCollabs(cbs.map(mapCollab))

    const clearPrivate = () => {
      setProfile(null)
      setApplications([])
      setEnrollments([])
      setOrders([])
      setCollabRequests([])
      setFavIds([])
      setAllProfiles([])
      setReports([])
      setActivity([])
      setMessages([])
    }

    if (!userId) {
      clearPrivate()
      return
    }

    const { data: p } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (!p) {
      clearPrivate()
      return
    }
    if (p.suspended) {
      await supabase.auth.signOut()
      clearPrivate()
      return
    }
    setProfile(mapProfile(p))

    const admin = p.role === 'admin'
    const [apps, ens, ords, crq, favs, profs, reps, acts, msgs] = await Promise.all([
      get(supabase.from('applications').select('*').order('created_at', { ascending: false })),
      get(supabase.from('enrollments').select('*').order('created_at', { ascending: false })),
      get(supabase.from('orders').select('*').order('created_at', { ascending: false })),
      get(supabase.from('collab_requests').select('*').order('created_at', { ascending: false })),
      get(supabase.from('favourites').select('creator_id').eq('user_id', userId)),
      admin ? get(supabase.from('profiles').select('*').order('created_at', { ascending: false })) : [],
      admin ? get(supabase.from('reports').select('*').order('created_at', { ascending: false })) : [],
      admin
        ? get(supabase.from('activity').select('*').order('created_at', { ascending: false }).limit(100))
        : [],
      admin ? get(supabase.from('messages').select('*').order('created_at', { ascending: false })) : []
    ])
    setApplications(apps.map(mapApplication))
    setEnrollments(ens.map(mapEnrollment))
    setOrders(ords.map(mapOrder))
    setCollabRequests(crq.map(mapCollabRequest))
    setFavIds(favs.map((f) => f.creator_id))
    setAllProfiles(profs.map(mapProfile))
    setReports(reps.map(mapReport))
    setActivity(acts.map((a) => ({ id: a.id, text: a.text, time: fmtTime(a.created_at) })))
    setMessages(
      msgs.map((m) => ({ id: m.id, name: m.name, email: m.email, text: m.text, date: fmtDate(m.created_at) }))
    )
  }

  // watch login state
  useEffect(() => {
    if (!isConfigured) {
      setAuthReady(true)
      return undefined
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  // (re)load data when the user logs in or out
  useEffect(() => {
    if (!authReady) return
    refresh().finally(() => setDataLoaded(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, userId])

  // toast auto hide
  useEffect(() => {
    if (!toast) return undefined
    const t = setTimeout(() => setToast(''), 3500)
    return () => clearTimeout(t)
  }, [toast])

  /* ------------------------------ derived data ------------------------------ */

  const currentUser = session && profile ? profile : null
  const isAdmin = currentUser?.role === 'admin'
  const email = currentUser?.email

  const myApplication = applications.find((a) => a.userId === userId) || null // newest first
  const isApprovedCreator = myApplication?.status === 'Approved'
  const myCreator = creators.find((c) => c.userId === userId) || null

  const getCreator = (id) => creators.find((c) => c.id === id)
  const creatorName = (id) => getCreator(id)?.name || 'ArtConnect Creator'

  const publicClasses = classes.filter((c) => !c.hidden)
  const publicProducts = products.filter((p) => !p.hidden)

  const myEnrollments = enrollments.filter((e) => e.userId === userId)
  const myOrders = orders.filter((o) => o.userId === userId)
  const myCollabRequests = collabRequests.filter((r) => r.userId === userId)
  const myFavs = favIds

  /* ------------------------------ helpers ------------------------------ */

  const showToast = (msg) => setToast(msg)

  // run a database call; show an error message if it fails
  const db = async (promise, okMessage) => {
    const { error } = await promise
    if (error) {
      showToast(error.message)
      return false
    }
    if (okMessage) showToast(okMessage)
    return true
  }

  const logActivity = (text) => {
    if (!userId) return
    supabase.from('activity').insert({ text }).then(() => {})
  }

  const closeModal = () => setModal(null)

  const nav = (target) => {
    setView(target)
    setMenuOpen(false)
    setModal(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openAuth = (mode, notice = '') => {
    setAuthError('')
    setAuthNotice(notice)
    setMenuOpen(false)
    setModal({ type: 'auth', mode })
  }

  // Returns true if logged in. Otherwise opens login with a message.
  const requireLogin = (notice) => {
    if (currentUser) return true
    openAuth('login', notice)
    return false
  }

  const linkClick = (target) => (e) => {
    e.preventDefault()
    nav(target)
  }

  /* ----------------------------- AUTH ----------------------------- */

  const handleAuth = async (e) => {
    e.preventDefault()
    if (busy) return
    const form = new FormData(e.currentTarget)
    const name = (form.get('fullName') || '').trim()
    const mail = (form.get('email') || '').trim().toLowerCase()
    const pass = form.get('password') || ''
    const confirm = form.get('confirm')
    const mode = modal?.mode

    if (!emailOk(mail)) return setAuthError('Please enter a valid email address.')
    if (pass.length < 6) return setAuthError('Password must be at least 6 characters.')

    setBusy(true)
    setAuthError('')
    try {
      if (mode === 'signup') {
        if (name.length < 2) return setAuthError('Please enter your full name.')
        if (pass !== confirm) return setAuthError('Passwords do not match.')

        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password: pass,
          options: { data: { full_name: name } }
        })
        if (error) return setAuthError(error.message)

        if (!data.session) {
          // Email confirmation is switched on in Supabase
          setAuthNotice('Account created! Check your email to confirm it, then login.')
          setModal({ type: 'auth', mode: 'login' })
          return
        }
        closeModal()
        setDashTab('profile')
        nav('dashboard')
        showToast(`Welcome to ArtConnect, ${name}!`)
        return
      }

      // login
      const { data, error } = await supabase.auth.signInWithPassword({
        email: mail,
        password: pass
      })
      if (error) return setAuthError(error.message)

      const { data: p } = await supabase
        .from('profiles')
        .select('role, suspended, full_name')
        .eq('id', data.user.id)
        .maybeSingle()

      if (p?.suspended) {
        await supabase.auth.signOut()
        return setAuthError('This account has been suspended by the admin.')
      }
      closeModal()
      nav(p?.role === 'admin' ? 'admin' : 'dashboard')
      showToast(`Welcome back${p?.full_name ? ', ' + p.full_name : ''}!`)
    } finally {
      setBusy(false)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setView('home')
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    showToast('You have been logged out.')
  }

  const handleProfileSave = async (e) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const fullName = (form.get('fullName') || '').trim()
    if (fullName.length < 2) return showToast('Please enter your full name.')

    const ok = await db(
      supabase
        .from('profiles')
        .update({
          full_name: fullName,
          city: (form.get('city') || '').trim(),
          bio: (form.get('bio') || '').trim()
        })
        .eq('id', userId),
      'Profile updated.'
    )
    if (ok) await refresh()
  }

  /* --------------------------- FAVOURITES --------------------------- */

  const toggleFav = async (creatorId) => {
    if (!requireLogin('Please login to save creators to your favourites.')) return
    const isFav = favIds.includes(creatorId)
    const ok = isFav
      ? await db(
          supabase.from('favourites').delete().eq('user_id', userId).eq('creator_id', creatorId),
          'Removed from favourites.'
        )
      : await db(
          supabase.from('favourites').insert({ user_id: userId, creator_id: creatorId }),
          'Saved to favourites.'
        )
    if (ok) setFavIds(isFav ? favIds.filter((id) => id !== creatorId) : [...favIds, creatorId])
  }

  /* ------------------------ CREATOR APPLICATION ------------------------ */

  const handleCreatorApplication = async (e) => {
    e.preventDefault()
    if (!requireLogin('Please login to apply as a creator.')) return

    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const fullName = (form.get('fullName') || '').trim()
    const mail = (form.get('email') || '').trim().toLowerCase()
    const city = (form.get('city') || '').trim()
    const skills = (form.get('skills') || '').trim()
    const bio = (form.get('bio') || '').trim()
    const portfolio = (form.get('portfolio') || '').trim()
    const category = form.get('category')
    const services = form.getAll('services')

    if (fullName.length < 2) return showToast('Please enter your full name.')
    if (!emailOk(mail)) return showToast('Please enter a valid email.')
    if (!city || !skills || bio.length < 10) {
      return showToast('Please fill in city, skills and a short bio (10+ characters).')
    }
    if (services.length === 0) return showToast('Please select at least one service.')

    const ok = await db(
      supabase.from('applications').insert({
        user_id: userId,
        full_name: fullName,
        contact_email: mail,
        city,
        category,
        skills,
        bio,
        portfolio,
        services
      }),
      'Application submitted! Status: Pending admin review.'
    )
    if (!ok) return
    logActivity(`Creator application submitted by ${fullName}`)
    formEl.reset()
    await refresh()
    setDashTab('application')
    nav('dashboard')
  }

  /* ------------------------------ LEARN ------------------------------ */

  const handleEnroll = async (cls) => {
    if (!requireLogin('Please login to request enrollment.')) return
    if (myEnrollments.some((en) => en.classId === cls.id && en.status !== 'Cancelled')) {
      return showToast('You have already requested this class.')
    }
    const ok = await db(
      supabase.from('enrollments').insert({
        user_id: userId,
        class_id: cls.id,
        title: cls.title,
        fee: cls.fee,
        name: currentUser.fullName
      }),
      'Enrollment request sent! Track it in your dashboard.'
    )
    if (!ok) return
    logActivity(`${currentUser.fullName} requested enrollment in "${cls.title}"`)
    closeModal()
    await refresh()
  }

  /* ------------------------------- SELL ------------------------------- */

  const handleOrder = async (e, product) => {
    e.preventDefault()
    if (!requireLogin('Please login to request this product.')) return
    const form = new FormData(e.currentTarget)
    const quantity = Math.max(1, parseInt(form.get('quantity'), 10) || 1)
    const note = (form.get('note') || '').trim()

    const ok = await db(
      supabase.from('orders').insert({
        user_id: userId,
        product_id: product.id,
        product_name: product.name,
        price: product.price,
        quantity,
        note,
        name: currentUser.fullName
      }),
      'Order request sent! No payment is taken on this site yet.'
    )
    if (!ok) return
    logActivity(`${currentUser.fullName} requested to buy "${product.name}"`)
    closeModal()
    await refresh()
  }

  /* ---------------------------- COLLABORATE ---------------------------- */

  const handleCreateCollab = async (e) => {
    e.preventDefault()
    if (!requireLogin('Please login to post a collaboration.')) return
    const form = new FormData(e.currentTarget)
    const title = (form.get('title') || '').trim()
    const description = (form.get('description') || '').trim()
    const skills = (form.get('skills') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    if (title.length < 3 || description.length < 10 || skills.length === 0) {
      return showToast('Please add a title, a description (10+ characters) and at least one skill.')
    }
    const ok = await db(
      supabase.from('collabs').insert({
        owner_id: userId,
        owner_name: currentUser.fullName,
        title,
        description,
        skills
      }),
      'Your collaboration opportunity is now live.'
    )
    if (!ok) return
    logActivity(`${currentUser.fullName} posted collaboration "${title}"`)
    closeModal()
    await refresh()
  }

  const toggleCollabStatus = async (collab) => {
    const next = collab.status === 'Open' ? 'Closed' : 'Open'
    const ok = await db(
      supabase.from('collabs').update({ status: next }).eq('id', collab.id),
      `Collaboration ${next.toLowerCase()}.`
    )
    if (ok) await refresh()
  }

  const handleCollabRequest = async (e, collab) => {
    e.preventDefault()
    if (!requireLogin('Please login to request a collaboration.')) return
    if (collab.ownerId && collab.ownerId === userId) {
      return showToast('You cannot request your own collaboration.')
    }
    if (myCollabRequests.some((r) => r.collabId === collab.id && r.status !== 'Cancelled')) {
      return showToast('You have already requested this collaboration.')
    }
    const form = new FormData(e.currentTarget)
    const message = (form.get('message') || '').trim()
    if (message.length < 10) return showToast('Please write a short message (10+ characters).')

    const ok = await db(
      supabase.from('collab_requests').insert({
        collab_id: collab.id,
        user_id: userId,
        title: collab.title,
        message,
        name: currentUser.fullName
      }),
      'Collaboration request sent!'
    )
    if (!ok) return
    logActivity(`${currentUser.fullName} requested to collaborate on "${collab.title}"`)
    closeModal()
    await refresh()
  }

  /* ------------------------------ REPORTS ------------------------------ */

  const openReport = (targetType, targetName) => {
    if (!requireLogin('Please login to submit a report.')) return
    setModal({ type: 'report', targetType, targetName })
  }

  const handleReport = async (e) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const reason = (form.get('reason') || '').trim()
    if (reason.length < 10) return showToast('Please describe the problem (10+ characters).')

    const ok = await db(
      supabase.from('reports').insert({
        user_id: userId,
        target_type: modal.targetType,
        target_name: modal.targetName,
        reason,
        by_name: currentUser.fullName
      }),
      'Report submitted to the admin team.'
    )
    if (!ok) return
    logActivity(`${currentUser.fullName} reported ${modal.targetType} "${modal.targetName}"`)
    closeModal()
    await refresh()
  }

  /* --------------------- CREATOR STUDIO (approved only) --------------------- */

  const handlePublishListing = async (e) => {
    e.preventDefault()
    if (!isApprovedCreator || !myCreator) {
      return showToast('Only approved creators can publish listings.')
    }
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const kind = form.get('kind')
    const title = (form.get('title') || '').trim()
    const description = (form.get('description') || '').trim()
    const price = Number(form.get('price'))

    if (title.length < 3 || description.length < 10 || !(price >= 0)) {
      return showToast('Please fill in a title, description (10+ characters) and a valid price.')
    }
    if (kind === 'class' && !myApplication.services.includes('Teach')) {
      return showToast('Your application does not include the Teach service.')
    }
    if (kind === 'product' && !myApplication.services.includes('Sell')) {
      return showToast('Your application does not include the Sell service.')
    }

    const request =
      kind === 'class'
        ? supabase.from('classes').insert({
            creator_id: myCreator.id,
            title,
            description,
            fee: price,
            schedule: (form.get('schedule') || 'To be announced').trim(),
            level: form.get('level'),
            mode: form.get('mode')
          })
        : supabase.from('products').insert({
            creator_id: myCreator.id,
            name: title,
            type: form.get('type'),
            description,
            price
          })

    const ok = await db(request, 'Listing published!')
    if (!ok) return
    logActivity(`${currentUser.fullName} published a ${kind}: "${title}"`)
    formEl.reset()
    await refresh()
  }

  const deleteListing = async (kind, id) => {
    if (!window.confirm('Delete this listing permanently?')) return
    const ok = await db(
      supabase.from(kind === 'class' ? 'classes' : 'products').delete().eq('id', id),
      'Listing deleted.'
    )
    if (ok) {
      logActivity('A listing was deleted')
      await refresh()
    }
  }

  /* --------------------------- ADMIN ACTIONS --------------------------- */

  const setApplicationStatus = async (id, status) => {
    const app = applications.find((a) => a.id === id)
    const ok = await db(
      supabase.from('applications').update({ status }).eq('id', id),
      `Application ${status.toLowerCase()}.`
    )
    if (ok) {
      logActivity(`Admin ${status.toLowerCase()} the application of ${app?.fullName}`)
      await refresh()
    }
  }

  // table: 'enrollments' | 'orders' | 'collab_requests'
  const setRequestStatus = async (table, id, status) => {
    const ok = await db(
      supabase.from(table).update({ status }).eq('id', id),
      `Request marked as ${status}.`
    )
    if (ok) {
      logActivity(`A ${table.replace('_', ' ')} request was marked ${status}`)
      await refresh()
    }
  }

  const toggleSuspend = async (user) => {
    const ok = await db(
      supabase.from('profiles').update({ suspended: !user.suspended }).eq('id', user.id),
      user.suspended ? 'User reinstated.' : 'User suspended.'
    )
    if (ok) {
      logActivity(`Admin changed suspension for ${user.email}`)
      await refresh()
    }
  }

  const deleteUser = async (user) => {
    if (!window.confirm(`Delete the account ${user.email}? This cannot be undone.`)) return
    const ok = await db(supabase.rpc('admin_delete_user', { target: user.id }), 'User deleted.')
    if (ok) {
      logActivity(`Admin deleted user ${user.email}`)
      await refresh()
    }
  }

  const toggleHidden = async (kind, item) => {
    const ok = await db(
      supabase
        .from(kind === 'class' ? 'classes' : 'products')
        .update({ hidden: !item.hidden })
        .eq('id', item.id),
      item.hidden ? 'Listing is now visible.' : 'Listing hidden.'
    )
    if (ok) await refresh()
  }

  const setReportStatus = async (id, status) => {
    const ok = await db(supabase.from('reports').update({ status }).eq('id', id), `Report ${status.toLowerCase()}.`)
    if (ok) await refresh()
  }

  const handleAddCategory = async (e) => {
    e.preventDefault()
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const name = (form.get('name') || '').trim()
    const icon = (form.get('icon') || '').trim() || '🎨'
    if (name.length < 2) return showToast('Please enter a category name.')
    if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      return showToast('That category already exists.')
    }
    const ok = await db(supabase.from('categories').insert({ name, icon }), 'Category added.')
    if (ok) {
      logActivity(`Admin added category "${name}"`)
      formEl.reset()
      await refresh()
    }
  }

  const removeCategory = async (name) => {
    if (!window.confirm(`Remove the category "${name}"?`)) return
    const ok = await db(supabase.from('categories').delete().eq('name', name), 'Category removed.')
    if (ok) {
      if (selectedCategory === name) setSelectedCategory('')
      logActivity(`Admin removed category "${name}"`)
      await refresh()
    }
  }

  /* --------------------------- CONTACT FORM --------------------------- */

  const handleContact = async (e) => {
    e.preventDefault()
    const formEl = e.currentTarget
    const form = new FormData(formEl)
    const name = (form.get('name') || '').trim()
    const mail = (form.get('email') || '').trim()
    const text = (form.get('message') || '').trim()
    if (name.length < 2 || !emailOk(mail) || text.length < 10) {
      return showToast('Please enter your name, a valid email and a message (10+ characters).')
    }
    const ok = await db(
      supabase.from('messages').insert({ name, email: mail, text }),
      'Message sent to the ArtConnect team!'
    )
    if (ok) formEl.reset()
  }

  /* ------------------------ FILTERED LISTS ------------------------ */

  const search = creatorSearch.trim().toLowerCase()
  const filteredCreators = creators.filter((c) => {
    const matchCategory = !selectedCategory || c.category === selectedCategory
    const matchSearch =
      !search ||
      [c.name, c.city, c.skills, c.category].join(' ').toLowerCase().includes(search)
    return matchCategory && matchSearch
  })

  const filteredClasses = publicClasses.filter(
    (c) =>
      (levelFilter === 'All' || c.level === levelFilter) &&
      (modeFilter === 'All' || c.mode === modeFilter)
  )

  const filteredProducts = publicProducts.filter(
    (p) => productFilter === 'All' || p.type === productFilter
  )

  const openCreator = (creator) => setModal({ type: 'creator', data: creator })
  const openClass = (cls) => setModal({ type: 'class', data: cls })
  const openProduct = (product) => setModal({ type: 'product', data: product })

  /* ============================== MODALS ============================== */

  const renderModal = () => {
    if (!modal) return null

    if (modal.type === 'auth') {
      const isLogin = modal.mode === 'login'
      return (
        <Modal onClose={closeModal}>
          <h2>{isLogin ? 'Welcome Back!' : 'Join ArtConnect'}</h2>
          <p>
            {isLogin
              ? 'Login to continue your creative journey.'
              : 'Create your account and discover new opportunities.'}
          </p>

          {authNotice && <p className="auth-message">{authNotice}</p>}

          <form onSubmit={handleAuth} noValidate>
            {!isLogin && (
              <input type="text" name="fullName" placeholder="Full Name" required />
            )}
            <input type="email" name="email" placeholder="Email Address" required />
            <input
              type="password"
              name="password"
              placeholder="Password (min 6 characters)"
              required
            />
            {!isLogin && (
              <input
                type="password"
                name="confirm"
                placeholder="Confirm Password"
                required
              />
            )}
            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? 'Please wait…' : isLogin ? 'Login' : 'Create Account'}
            </button>
          </form>

          {authError && <p className="auth-message error">{authError}</p>}

          <p className="auth-switch">
            {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
            <span
              onClick={() => {
                setAuthError('')
                setAuthNotice('')
                setModal({ type: 'auth', mode: isLogin ? 'signup' : 'login' })
              }}
            >
              {isLogin ? 'Sign Up' : 'Login'}
            </span>
          </p>
        </Modal>
      )
    }

    if (modal.type === 'creator') {
      const c = modal.data
      const theirClasses = publicClasses.filter((cl) => cl.creatorId === c.id)
      const theirProducts = publicProducts.filter((p) => p.creatorId === c.id)
      return (
        <Modal onClose={closeModal} wide>
          <div className="creator-avatar">{c.emoji}</div>
          <h2>{c.name}</h2>
          <p>📍 {c.city}</p>
          <h3>{c.category}</h3>
          <p>
            <strong>Skills:</strong> {c.skills}
          </p>
          <p>{c.bio}</p>
          {c.portfolio && (
            <p>
              <strong>Portfolio:</strong> {c.portfolio}
            </p>
          )}

          <h3>Services Offered</h3>
          <div className="tag-row center">
            {c.services.map((s) => (
              <span key={s}>{s}</span>
            ))}
          </div>

          {theirClasses.length > 0 && (
            <>
              <h3>Classes</h3>
              <div className="modal-list">
                {theirClasses.map((cl) => (
                  <button key={cl.id} className="link-row" onClick={() => openClass(cl)}>
                    {cl.emoji} {cl.title} – ₹{cl.fee}
                  </button>
                ))}
              </div>
            </>
          )}

          {theirProducts.length > 0 && (
            <>
              <h3>Products</h3>
              <div className="modal-list">
                {theirProducts.map((p) => (
                  <button key={p.id} className="link-row" onClick={() => openProduct(p)}>
                    {p.emoji} {p.name} – ₹{p.price}
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="modal-actions">
            <button className="auth-submit" onClick={() => toggleFav(c.id)}>
              {myFavs.includes(c.id) ? '♥ Remove from Favourites' : '♡ Save to Favourites'}
            </button>
            <button className="auth-submit alt" onClick={() => nav('collaborate')}>
              🤝 Collaborate
            </button>
            <button className="auth-submit alt" onClick={() => openReport('creator', c.name)}>
              🚩 Report
            </button>
          </div>
        </Modal>
      )
    }

    if (modal.type === 'class') {
      const cls = modal.data
      return (
        <Modal onClose={closeModal} wide>
          <div className="item-image">{cls.emoji}</div>
          <h2>{cls.title}</h2>
          <p>
            Instructor: <strong>{creatorName(cls.creatorId)}</strong>
            {getCreator(cls.creatorId) && ` (${getCreator(cls.creatorId).city})`}
          </p>
          <p>{cls.description}</p>
          <div className="detail-list">
            <p><strong>Fee:</strong> ₹{cls.fee}</p>
            <p><strong>Schedule:</strong> {cls.schedule}</p>
            <p><strong>Level:</strong> {cls.level}</p>
            <p><strong>Mode:</strong> {cls.mode}</p>
          </div>
          <p className="demo-note">
            Enrollment is a request only. No payment is taken on this site yet.
          </p>
          <div className="modal-actions">
            <button className="auth-submit" onClick={() => handleEnroll(cls)}>
              Request Enrollment
            </button>
            {getCreator(cls.creatorId) && (
              <button
                className="auth-submit alt"
                onClick={() => openCreator(getCreator(cls.creatorId))}
              >
                View Instructor
              </button>
            )}
            <button className="auth-submit alt" onClick={() => openReport('class', cls.title)}>
              🚩 Report
            </button>
          </div>
        </Modal>
      )
    }

    if (modal.type === 'product') {
      const p = modal.data
      return (
        <Modal onClose={closeModal} wide>
          <div className="item-image">{p.emoji}</div>
          <h2>{p.name}</h2>
          <p className="item-meta">{p.type}</p>
          <p>{p.description}</p>
          <h3>₹{p.price}</h3>
          <p>
            Creator: <strong>{creatorName(p.creatorId)}</strong>
            {getCreator(p.creatorId) && ` (${getCreator(p.creatorId).city})`}
          </p>

          <form onSubmit={(e) => handleOrder(e, p)}>
            <input type="number" name="quantity" min="1" max="20" defaultValue="1" required />
            <textarea
              name="note"
              placeholder="Notes for the creator (colours, name, size...)"
              rows="3"
            />
            <p className="demo-note">
              This sends a purchase request. Payment and delivery are not part of this site yet.
            </p>
            <button type="submit" className="auth-submit">
              Request to Buy
            </button>
          </form>

          <div className="modal-actions">
            {getCreator(p.creatorId) && (
              <button
                className="auth-submit alt"
                onClick={() => openCreator(getCreator(p.creatorId))}
              >
                View Creator
              </button>
            )}
            <button className="auth-submit alt" onClick={() => openReport('product', p.name)}>
              🚩 Report
            </button>
          </div>
        </Modal>
      )
    }

    if (modal.type === 'collabCreate') {
      return (
        <Modal onClose={closeModal}>
          <h2>Post a Collaboration 🤝</h2>
          <p>Describe your project and the skills you need.</p>
          <form onSubmit={handleCreateCollab}>
            <input type="text" name="title" placeholder="Project title" required />
            <textarea name="description" placeholder="Project description" rows="4" required />
            <input
              type="text"
              name="skills"
              placeholder="Required skills (comma separated)"
              required
            />
            <button type="submit" className="auth-submit">
              Post Opportunity
            </button>
          </form>
        </Modal>
      )
    }

    if (modal.type === 'collabRequest') {
      const c = modal.data
      return (
        <Modal onClose={closeModal}>
          <h2>Request Collaboration</h2>
          <p>
            <strong>{c.title}</strong> – posted by {c.owner}
          </p>
          <form onSubmit={(e) => handleCollabRequest(e, c)}>
            <textarea
              name="message"
              placeholder="Introduce yourself and explain how you can help"
              rows="4"
              required
            />
            <button type="submit" className="auth-submit">
              Send Request
            </button>
          </form>
        </Modal>
      )
    }

    if (modal.type === 'report') {
      return (
        <Modal onClose={closeModal}>
          <h2>Report {modal.targetType}</h2>
          <p>
            <strong>{modal.targetName}</strong>
          </p>
          <form onSubmit={handleReport}>
            <textarea name="reason" placeholder="What is the problem?" rows="4" required />
            <button type="submit" className="auth-submit">
              Submit Report
            </button>
          </form>
        </Modal>
      )
    }

    return null
  }

  /* ============================== NAVBAR ============================== */

  const navItems = [
    ['home', 'Home'],
    ['creators', 'Explore Creators'],
    ['learn', 'Learn'],
    ['teach', 'Teach'],
    ['sell', 'Sell'],
    ['collaborate', 'Collaborate'],
    ['about', 'About Us'],
    ['contact', 'Contact']
  ]

  const renderNavbar = () => (
    <nav className="navbar">
      <h2 className="logo" onClick={() => nav('home')} style={{ cursor: 'pointer' }}>
        ArtConnect<span>.</span>
      </h2>

      <button
        className="menu-toggle"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label="Toggle menu"
      >
        {menuOpen ? '✕' : '☰'}
      </button>

      <div className={`nav-links ${menuOpen ? 'open' : ''}`}>
        {navItems.map(([key, label]) => (
          <a
            key={key}
            href={`#${key}`}
            className={view === key ? 'active' : ''}
            onClick={linkClick(key)}
          >
            {label}
          </a>
        ))}
      </div>

      <div className={`nav-buttons ${menuOpen ? 'open' : ''}`}>
        {session ? (
          <>
            <button
              className="login"
              onClick={() => nav(isAdmin ? 'admin' : 'dashboard')}
            >
              {isAdmin ? 'Admin' : 'Dashboard'}
            </button>
            <button className="signup" onClick={handleLogout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <button className="login" onClick={() => openAuth('login')}>
              Login
            </button>
            <button className="signup" onClick={() => openAuth('signup')}>
              Sign Up
            </button>
          </>
        )}
      </div>
    </nav>
  )

  /* =============================== HOME =============================== */

  const renderHome = () => (
    <>
      <section className="hero-section" id="home">
        <div className="hero-overlay"></div>
        <div className="hero-content">
          <p className="tagline">WELCOME TO ARTCONNECT</p>
          <h1>Teach • Sell • Collaborate</h1>
          <p className="hero-tagline-line">Every Talent Deserves an Opportunity.</p>
          <p className="hero-description">
            ArtConnect connects creative people across India. Discover creative talents,
            learn new skills, sell your handmade work and collaborate with other creators.
          </p>
          <div className="hero-buttons">
            <button className="primary-btn" onClick={() => nav('creators')}>
              Explore Creators
            </button>
            <button className="secondary-btn" onClick={() => nav('teach')}>
              Become a Creator
            </button>
          </div>
        </div>
      </section>

      <section className="categories" id="explore">
        <p className="tagline">DISCOVER YOUR PASSION</p>
        <h2>Explore Creative Worlds</h2>
        <div className="category-grid">
          {categories.map((cat) => (
            <div
              className="category-card"
              key={cat.name}
              onClick={() => {
                setSelectedCategory(cat.name)
                setCreatorSearch('')
                nav('creators')
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setSelectedCategory(cat.name)
                  nav('creators')
                }
              }}
            >
              <span>{cat.icon}</span>
              <h3>{cat.name}</h3>
            </div>
          ))}
        </div>
      </section>

      <section className="featured-section">
        <p className="tagline">MEET THE TALENT</p>
        <h2>Featured Creators</h2>
        <p className="featured-description">
          Discover inspiring artists and explore their creative work.
        </p>
        <div className="creators-grid">
          {creators.slice(0, 3).map((c) => (
            <CreatorCard
              key={c.id}
              creator={c}
              isFav={myFavs.includes(c.id)}
              onView={openCreator}
              onFav={toggleFav}
            />
          ))}
        </div>
        <button
          className="view-all-btn"
          onClick={() => {
            setSelectedCategory('')
            nav('creators')
          }}
        >
          See All Creators
        </button>
      </section>

      <section className="services-section" id="services">
        <p className="tagline">WHAT YOU CAN DO</p>
        <h2>Turn Your Talent Into Opportunity</h2>
        <div className="services-grid">
          <div className="service-card">
            <div className="service-icon">📚</div>
            <h3>Teach</h3>
            <p>Share your creative skills, inspire learners and earn by teaching.</p>
            <a href="#teach" onClick={linkClick('teach')}>Explore Teaching →</a>
          </div>
          <div className="service-card">
            <div className="service-icon">🛍️</div>
            <h3>Sell</h3>
            <p>Showcase your handmade products, artwork and customised creations.</p>
            <a href="#sell" onClick={linkClick('sell')}>Explore Marketplace →</a>
          </div>
          <div className="service-card">
            <div className="service-icon">🤝</div>
            <h3>Collaborate</h3>
            <p>Connect with talented creators and bring creative ideas to life.</p>
            <a href="#collaborate" onClick={linkClick('collaborate')}>Find Collaborators →</a>
          </div>
        </div>
      </section>

      <section className="home-block">
        <p className="tagline">LEARN SOMETHING NEW</p>
        <h2>Popular Classes</h2>
        <div className="item-grid">
          {publicClasses.slice(0, 3).map((cls) => (
            <ClassCard
              key={cls.id}
              cls={cls}
              creatorName={creatorName(cls.creatorId)}
              onView={openClass}
            />
          ))}
        </div>
        <button className="view-all-btn" onClick={() => nav('learn')}>
          See All Classes
        </button>
      </section>

      <section className="home-block alt-bg">
        <p className="tagline">SHOP HANDMADE</p>
        <h2>Featured Products</h2>
        <div className="item-grid">
          {publicProducts.slice(0, 3).map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              creatorName={creatorName(p.creatorId)}
              onView={openProduct}
            />
          ))}
        </div>
        <button className="view-all-btn" onClick={() => nav('sell')}>
          Visit Marketplace
        </button>
      </section>

      <section className="how-section">
        <p className="tagline">SIMPLE STEPS</p>
        <h2>How ArtConnect Works</h2>
        <div className="steps-grid">
          <div className="step-card">
            <span>01</span>
            <h3>Create Your Account</h3>
            <p>Join ArtConnect and create your personal profile.</p>
          </div>
          <div className="step-card">
            <span>02</span>
            <h3>Explore Opportunities</h3>
            <p>Discover creators, creative classes and handmade products.</p>
          </div>
          <div className="step-card">
            <span>03</span>
            <h3>Connect & Grow</h3>
            <p>Learn, sell your creations and collaborate with others.</p>
          </div>
        </div>
      </section>

      <section className="about-section" id="about">
        <h2>One Platform. Endless Opportunities.</h2>
        <p>Teach your skills. Sell your creations. Collaborate with creators.</p>
        <button className="primary-btn" onClick={() => nav('about')}>
          Learn More About Us
        </button>
      </section>

      <section className="contact-section">
        <p className="tagline">LET'S CONNECT</p>
        <h2>Have a Creative Idea?</h2>
        <p>
          Whether you want to learn, sell or collaborate, ArtConnect is here to help you
          grow.
        </p>
        <button className="contact-btn" onClick={() => nav('contact')}>
          Contact Us →
        </button>
      </section>
    </>
  )

  /* ============================ CREATORS ============================ */

  const renderCreators = () => (
    <section className="page-section creators-section">
      <SectionHeader
        tag="MEET THE CREATORS"
        title={selectedCategory || 'Explore Creators'}
        subtitle="Search by name, city or skill, or filter by category."
      />

      <input
        className="page-search"
        type="text"
        placeholder="🔍 Search creators by name, city or skill"
        value={creatorSearch}
        onChange={(e) => setCreatorSearch(e.target.value)}
      />

      <div className="filter-row">
        <button
          className={`filter-pill ${!selectedCategory ? 'active' : ''}`}
          onClick={() => setSelectedCategory('')}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat.name}
            className={`filter-pill ${selectedCategory === cat.name ? 'active' : ''}`}
            onClick={() => setSelectedCategory(cat.name)}
          >
            {cat.icon} {cat.name}
          </button>
        ))}
      </div>

      {filteredCreators.length === 0 ? (
        <p className="empty-text">No creators found for this search yet.</p>
      ) : (
        <div className="creators-grid">
          {filteredCreators.map((c) => (
            <CreatorCard
              key={c.id}
              creator={c}
              isFav={myFavs.includes(c.id)}
              onView={openCreator}
              onFav={toggleFav}
            />
          ))}
        </div>
      )}

      {(selectedCategory || creatorSearch) && (
        <button
          className="view-all-btn"
          onClick={() => {
            setSelectedCategory('')
            setCreatorSearch('')
          }}
        >
          View All Creators
        </button>
      )}
    </section>
  )

  /* ============================== LEARN ============================== */

  const renderLearn = () => (
    <section className="page-section">
      <SectionHeader
        tag="LEARN"
        title="Classes & Workshops"
        subtitle="Learn creative skills from talented teachers. Request enrollment in one click."
      />

      <div className="filter-row">
        <label>
          Level:{' '}
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
            <option>All</option>
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>All Levels</option>
          </select>
        </label>
        <label>
          Mode:{' '}
          <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)}>
            <option>All</option>
            <option>Online</option>
            <option>Offline</option>
          </select>
        </label>
      </div>

      {filteredClasses.length === 0 ? (
        <p className="empty-text">No classes match these filters.</p>
      ) : (
        <div className="item-grid">
          {filteredClasses.map((cls) => (
            <ClassCard
              key={cls.id}
              cls={cls}
              creatorName={creatorName(cls.creatorId)}
              onView={openClass}
            />
          ))}
        </div>
      )}
    </section>
  )

  /* ============================== TEACH ============================== */

  const renderTeach = () => (
    <section className="page-section">
      <SectionHeader
        tag="TEACH"
        title="Become an ArtConnect Creator"
        subtitle="Apply to teach, sell or collaborate. Applications are reviewed by an admin. Only approved creators can publish public listings."
      />

      {!session ? (
        <div className="info-card">
          <h3>Login required</h3>
          <p>Please login or create an account to apply as a creator.</p>
          <button className="primary-btn" onClick={() => openAuth('login', 'Please login to apply as a creator.')}>
            Login to Apply
          </button>
        </div>
      ) : !currentUser ? (
        <p className="empty-text">Loading your account…</p>
      ) : isAdmin ? (
        <div className="info-card">
          <p>Admin accounts cannot apply as a creator. Please use a normal account.</p>
        </div>
      ) : myApplication && myApplication.status !== 'Rejected' ? (
        <div className="info-card">
          <h3>Your Application</h3>
          <p>
            Status: <StatusBadge status={myApplication.status} />
          </p>
          {myApplication.status === 'Pending' && (
            <p>An admin will review your application soon.</p>
          )}
          {myApplication.status === 'Approved' && (
            <>
              <p>🎉 You are an approved creator! You can now publish listings.</p>
              <button
                className="primary-btn"
                onClick={() => {
                  setDashTab('studio')
                  nav('dashboard')
                }}
              >
                Open Creator Studio
              </button>
            </>
          )}
        </div>
      ) : (
        <form className="page-form" onSubmit={handleCreatorApplication}>
          {myApplication?.status === 'Rejected' && (
            <p className="auth-message error">
              Your previous application was rejected. You can apply again.
            </p>
          )}
          <h3>Creator Application</h3>
          <input
            type="text"
            name="fullName"
            placeholder="Full Name"
            defaultValue={currentUser.fullName}
            required
          />
          <input
            type="email"
            name="email"
            placeholder="Email"
            defaultValue={currentUser.email}
            required
          />
          <input type="text" name="city" placeholder="City (no home address)" required />
          <select name="category" defaultValue={categories[0]?.name}>
            {categories.map((cat) => (
              <option key={cat.name}>{cat.name}</option>
            ))}
          </select>
          <input type="text" name="skills" placeholder="Skills (e.g. watercolour, resin art)" required />
          <textarea name="bio" placeholder="Short bio" rows="4" required />
          <textarea
            name="portfolio"
            placeholder="Portfolio details (past work, exhibitions, links)"
            rows="3"
          />
          <p>Services offered:</p>
          <div className="check-row">
            <label><input type="checkbox" name="services" value="Teach" /> Teach</label>
            <label><input type="checkbox" name="services" value="Sell" /> Sell</label>
            <label><input type="checkbox" name="services" value="Collaborate" /> Collaborate</label>
          </div>
          <button type="submit" className="auth-submit">
            Submit Application
          </button>
        </form>
      )}
    </section>
  )

  /* =============================== SELL =============================== */

  const renderSell = () => (
    <section className="page-section">
      <SectionHeader
        tag="SELL"
        title="Creative Marketplace"
        subtitle="Handmade products from creators across India. Send a request to buy – payments are not built in yet."
      />

      <div className="filter-row">
        {['All', ...PRODUCT_TYPES].map((type) => (
          <button
            key={type}
            className={`filter-pill ${productFilter === type ? 'active' : ''}`}
            onClick={() => setProductFilter(type)}
          >
            {type}
          </button>
        ))}
      </div>

      {filteredProducts.length === 0 ? (
        <p className="empty-text">No products in this category yet.</p>
      ) : (
        <div className="item-grid">
          {filteredProducts.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              creatorName={creatorName(p.creatorId)}
              onView={openProduct}
            />
          ))}
        </div>
      )}

      <div className="info-card">
        <h3>Want to sell your creations?</h3>
        <p>Apply as a creator. Once approved you can publish your own products.</p>
        <button className="primary-btn" onClick={() => nav('teach')}>
          Apply as Creator
        </button>
      </div>
    </section>
  )

  /* ============================ COLLABORATE ============================ */

  const renderCollaborate = () => (
    <section className="page-section">
      <SectionHeader
        tag="COLLABORATE"
        title="Collaboration Opportunities"
        subtitle="Find creative projects to join, or post your own."
      />

      <button
        className="primary-btn"
        onClick={() => {
          if (requireLogin('Please login to post a collaboration.')) {
            setModal({ type: 'collabCreate' })
          }
        }}
      >
        + Post a Collaboration
      </button>

      <div className="item-grid">
        {collabs.map((c) => (
          <CollabCard
            key={c.id}
            collab={c}
            onRequest={(collab) => {
              if (!requireLogin('Please login to request a collaboration.')) return
              if (collab.ownerId && collab.ownerId === userId) {
                return showToast('This is your own collaboration post.')
              }
              if (collab.status === 'Closed') {
                return showToast('This collaboration is closed.')
              }
              setModal({ type: 'collabRequest', data: collab })
            }}
          />
        ))}
      </div>
    </section>
  )

  /* =============================== ABOUT =============================== */

  const renderAbout = () => (
    <section className="page-section">
      <SectionHeader
        tag="ABOUT US"
        title="One Platform. Endless Opportunities."
        subtitle="Every Talent Deserves an Opportunity."
      />
      <div className="info-card">
        <p>
          ArtConnect is a platform that connects creative people across India. Painters,
          musicians, dancers, crafters, photographers and designers can teach their skills,
          sell their creative products and collaborate with others – all in one place.
        </p>
        <p>
          We believe many talented people never get the chance to share their work. ArtConnect
          gives every creator a simple way to be discovered.
        </p>
      </div>
      <div className="services-grid">
        <div className="service-card">
          <div className="service-icon">📚</div>
          <h3>Teach</h3>
          <p>Run classes and workshops, online or in person.</p>
        </div>
        <div className="service-card">
          <div className="service-icon">🛍️</div>
          <h3>Sell</h3>
          <p>Reach buyers who love handmade, original work.</p>
        </div>
        <div className="service-card">
          <div className="service-icon">🤝</div>
          <h3>Collaborate</h3>
          <p>Team up on projects with other creative people.</p>
        </div>
      </div>
    </section>
  )

  /* ============================== CONTACT ============================== */

  const renderContact = () => (
    <section className="page-section">
      <SectionHeader
        tag="CONTACT"
        title="Get in Touch"
        subtitle="Questions, ideas or feedback? Send us a message."
      />
      <form className="page-form" onSubmit={handleContact}>
        <input type="text" name="name" placeholder="Your Name" required />
        <input type="email" name="email" placeholder="Your Email" required />
        <textarea name="message" placeholder="Your message" rows="5" required />
        <button type="submit" className="auth-submit">
          Send Message
        </button>
        <p className="demo-note">
          Messages are saved for the admin team to read. You can also email{' '}
          <a href="mailto:hello@artconnect.in">hello@artconnect.in</a>.
        </p>
      </form>
    </section>
  )

  /* ============================= DASHBOARD ============================= */

  const renderDashboard = () => {
    if (session && !currentUser) {
      return (
        <section className="page-section">
          <p className="empty-text">Loading your account…</p>
        </section>
      )
    }
    if (!currentUser || isAdmin) {
      return (
        <section className="page-section">
          <div className="info-card">
            <h3>{isAdmin ? 'Admin account' : 'Please login'}</h3>
            {isAdmin ? (
              <button className="primary-btn" onClick={() => nav('admin')}>
                Go to Admin Dashboard
              </button>
            ) : (
              <button className="primary-btn" onClick={() => openAuth('login')}>
                Login
              </button>
            )}
          </div>
        </section>
      )
    }

    const tabs = [
      ['profile', '👤 My Profile'],
      ['classes', '📚 Enrollment Requests'],
      ['orders', '📦 Order Requests'],
      ['collabs', '🤝 Collaboration Requests'],
      ['favourites', '♥ Saved Creators'],
      ['application', '🎨 Creator Application']
    ]
    if (isApprovedCreator) tabs.push(['studio', '🛍️ Creator Studio'])

    const myListingsClasses = myCreator ? classes.filter((c) => c.creatorId === myCreator.id) : []
    const myListingsProducts = myCreator ? products.filter((p) => p.creatorId === myCreator.id) : []
    const myPosts = collabs.filter((c) => c.ownerId === userId)

    return (
      <section className="dashboard-section">
        <div className="dashboard-header">
          <div>
            <p className="tagline">YOUR CREATIVE SPACE</p>
            <h1>Welcome, {currentUser.fullName}! 👋</h1>
            <p>Explore opportunities and grow your creativity.</p>
          </div>
          <div>
            <button className="login" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>

        <div className="dash-tabs">
          {tabs.map(([key, label]) => (
            <button
              key={key}
              className={`filter-pill ${dashTab === key ? 'active' : ''}`}
              onClick={() => setDashTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dashboard-card">
          {dashTab === 'profile' && (
            <form className="page-form" onSubmit={handleProfileSave}>
              <h3>My Profile</h3>
              <input type="text" name="fullName" defaultValue={currentUser.fullName} placeholder="Full Name" required />
              <input type="email" value={currentUser.email || ''} readOnly />
              <input type="text" name="city" defaultValue={currentUser.city} placeholder="City (no home address)" />
              <textarea name="bio" defaultValue={currentUser.bio} placeholder="About me" rows="4" />
              <button type="submit" className="auth-submit">Save Profile</button>
              <p className="demo-note">Member since {currentUser.joined}.</p>
            </form>
          )}

          {dashTab === 'classes' && (
            <>
              <h3>My Classes / Enrollment Requests</h3>
              {myEnrollments.length === 0 ? (
                <p className="empty-text">
                  No enrollment requests yet.{' '}
                  <button className="text-btn" onClick={() => nav('learn')}>Browse classes</button>
                </p>
              ) : (
                myEnrollments.map((en) => (
                  <div className="list-row" key={en.id}>
                    <div>
                      <h4>{en.title}</h4>
                      <p>Fee: ₹{en.fee} • Requested on {en.date}</p>
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={en.status} />
                      {en.status === 'Pending' && (
                        <button className="mini-btn" onClick={() => setRequestStatus('enrollments', en.id, 'Cancelled')}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {dashTab === 'orders' && (
            <>
              <h3>My Product Order Requests</h3>
              {myOrders.length === 0 ? (
                <p className="empty-text">
                  No order requests yet.{' '}
                  <button className="text-btn" onClick={() => nav('sell')}>Visit marketplace</button>
                </p>
              ) : (
                myOrders.map((o) => (
                  <div className="list-row" key={o.id}>
                    <div>
                      <h4>{o.productName}</h4>
                      <p>
                        Qty {o.quantity} • ₹{o.price * o.quantity} • {o.date}
                      </p>
                      {o.note && <p>Note: {o.note}</p>}
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={o.status} />
                      {o.status === 'Pending' && (
                        <button className="mini-btn" onClick={() => setRequestStatus('orders', o.id, 'Cancelled')}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {dashTab === 'collabs' && (
            <>
              <h3>My Collaboration Requests</h3>
              {myCollabRequests.length === 0 ? (
                <p className="empty-text">
                  No collaboration requests yet.{' '}
                  <button className="text-btn" onClick={() => nav('collaborate')}>Find projects</button>
                </p>
              ) : (
                myCollabRequests.map((r) => (
                  <div className="list-row" key={r.id}>
                    <div>
                      <h4>{r.title}</h4>
                      <p>{r.message}</p>
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={r.status} />
                      {r.status === 'Pending' && (
                        <button className="mini-btn" onClick={() => setRequestStatus('collab_requests', r.id, 'Cancelled')}>
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}

              <h3 style={{ marginTop: 24 }}>My Posted Collaborations</h3>
              {myPosts.length === 0 ? (
                <p className="empty-text">You have not posted any collaborations.</p>
              ) : (
                myPosts.map((c) => (
                  <div className="list-row" key={c.id}>
                    <div>
                      <h4>{c.title}</h4>
                      <p>
                        Requests received:{' '}
                        {collabRequests.filter((r) => r.collabId === c.id).length}
                      </p>
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={c.status} />
                      <button className="mini-btn" onClick={() => toggleCollabStatus(c)}>
                        {c.status === 'Open' ? 'Close' : 'Reopen'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {dashTab === 'favourites' && (
            <>
              <h3>Saved Creators</h3>
              {myFavs.length === 0 ? (
                <p className="empty-text">
                  You have not saved any creators.{' '}
                  <button className="text-btn" onClick={() => nav('creators')}>Explore creators</button>
                </p>
              ) : (
                <div className="creators-grid">
                  {myFavs
                    .map((id) => getCreator(id))
                    .filter(Boolean)
                    .map((c) => (
                      <CreatorCard
                        key={c.id}
                        creator={c}
                        isFav
                        onView={openCreator}
                        onFav={toggleFav}
                      />
                    ))}
                </div>
              )}
            </>
          )}

          {dashTab === 'application' && (
            <>
              <h3>Creator Application Status</h3>
              {!myApplication ? (
                <p className="empty-text">
                  You have not applied yet.{' '}
                  <button className="text-btn" onClick={() => nav('teach')}>Apply as Creator</button>
                </p>
              ) : (
                <div>
                  <p>Status: <StatusBadge status={myApplication.status} /></p>
                  <p><strong>Name:</strong> {myApplication.fullName}</p>
                  <p><strong>City:</strong> {myApplication.city}</p>
                  <p><strong>Category:</strong> {myApplication.category}</p>
                  <p><strong>Skills:</strong> {myApplication.skills}</p>
                  <p><strong>Services:</strong> {myApplication.services.join(', ')}</p>
                  <p><strong>Submitted:</strong> {myApplication.date}</p>
                  {myApplication.status === 'Pending' && (
                    <p>Waiting for admin review.</p>
                  )}
                  {myApplication.status === 'Rejected' && (
                    <button className="primary-btn" onClick={() => nav('teach')}>
                      Apply Again
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {dashTab === 'studio' && isApprovedCreator && (
            <>
              <h3>Creator Studio</h3>
              <p>Publish classes (Teach) or products (Sell). Only approved creators can do this.</p>
              <form className="page-form" onSubmit={handlePublishListing}>
                <select name="kind" defaultValue="product">
                  <option value="product">Product (needs Sell service)</option>
                  <option value="class">Class (needs Teach service)</option>
                </select>
                <input type="text" name="title" placeholder="Title / Product name" required />
                <textarea name="description" placeholder="Description" rows="3" required />
                <input type="number" name="price" min="0" placeholder="Price / Fee (₹)" required />
                <select name="type" defaultValue={PRODUCT_TYPES[0]}>
                  {PRODUCT_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <input type="text" name="schedule" placeholder="Class schedule (for classes)" />
                <select name="level" defaultValue="Beginner">
                  <option>Beginner</option>
                  <option>Intermediate</option>
                  <option>All Levels</option>
                </select>
                <select name="mode" defaultValue="Online">
                  <option>Online</option>
                  <option>Offline</option>
                </select>
                <p className="demo-note">
                  Product type is used for products; schedule, level and mode are used for classes.
                </p>
                <button type="submit" className="auth-submit">Publish Listing</button>
              </form>

              <h4>My Published Listings</h4>
              {myListingsClasses.length + myListingsProducts.length === 0 ? (
                <p className="empty-text">Nothing published yet.</p>
              ) : (
                <>
                  {myListingsClasses.map((c) => (
                    <div className="list-row" key={c.id}>
                      <div><h4>🎓 {c.title}</h4><p>₹{c.fee} • {c.mode}</p></div>
                      <div className="row-actions">
                        {c.hidden && <StatusBadge status="Hidden" />}
                        <button className="mini-btn" onClick={() => deleteListing('class', c.id)}>Delete</button>
                      </div>
                    </div>
                  ))}
                  {myListingsProducts.map((p) => (
                    <div className="list-row" key={p.id}>
                      <div><h4>🛍️ {p.name}</h4><p>₹{p.price} • {p.type}</p></div>
                      <div className="row-actions">
                        {p.hidden && <StatusBadge status="Hidden" />}
                        <button className="mini-btn" onClick={() => deleteListing('product', p.id)}>Delete</button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </div>
      </section>
    )
  }

  /* ============================ ADMIN DASHBOARD ============================ */

  const renderAdmin = () => {
    if (session && !currentUser) {
      return (
        <section className="page-section">
          <p className="empty-text">Loading your account…</p>
        </section>
      )
    }
    if (!isAdmin) {
      return (
        <section className="page-section">
          <div className="info-card">
            <h3>Admin access only</h3>
            <p>Login with an admin account to view this page.</p>
            {!session && (
              <button className="primary-btn" onClick={() => openAuth('login')}>
                Login
              </button>
            )}
          </div>
        </section>
      )
    }

    const adminTabs = [
      ['applications', '📝 Applications'],
      ['requests', '📬 Requests'],
      ['users', '👥 Users'],
      ['listings', '🛍️ Listings'],
      ['reports', '🚩 Reports'],
      ['categories', '🏷️ Categories'],
      ['activity', '📈 Activity']
    ]

    const otherUsers = allProfiles.filter((u) => u.id !== userId)
    const pendingApps = applications.filter((a) => a.status === 'Pending').length
    const openReports = reports.filter((r) => r.status === 'Open').length

    const requestRow = (table, r, label) => (
      <div className="list-row" key={r.id}>
        <div>
          <h4>{label}</h4>
          <p>By {r.name} • {r.date}</p>
        </div>
        <div className="row-actions">
          <StatusBadge status={r.status} />
          <button className="mini-btn" onClick={() => setRequestStatus(table, r.id, 'Approved')}>Approve</button>
          <button className="mini-btn danger" onClick={() => setRequestStatus(table, r.id, 'Declined')}>Decline</button>
        </div>
      </div>
    )

    return (
      <section className="dashboard-section">
        <div className="dashboard-header">
          <div>
            <p className="tagline">ADMIN PANEL</p>
            <h1>Admin Dashboard 🛡️</h1>
            <p>Manage applications, users, listings, reports and categories.</p>
          </div>
          <div>
            <button className="login" onClick={refresh}>↻ Refresh</button>
            <button className="login" onClick={handleLogout}>Logout</button>
          </div>
        </div>

        <div className="stats-row">
          <div className="stat-card"><strong>{otherUsers.length}</strong><span>Users</span></div>
          <div className="stat-card"><strong>{pendingApps}</strong><span>Pending applications</span></div>
          <div className="stat-card"><strong>{classes.length + products.length}</strong><span>Listings</span></div>
          <div className="stat-card"><strong>{openReports}</strong><span>Open reports</span></div>
        </div>

        <div className="dash-tabs">
          {adminTabs.map(([key, label]) => (
            <button
              key={key}
              className={`filter-pill ${adminTab === key ? 'active' : ''}`}
              onClick={() => setAdminTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="dashboard-card">
          {adminTab === 'applications' && (
            <>
              <h3>Creator Applications</h3>
              {applications.length === 0 ? (
                <p className="empty-text">No creator applications yet.</p>
              ) : (
                applications.map((a) => (
                  <div className="list-row" key={a.id}>
                    <div>
                      <h4>{a.fullName} – {a.city}</h4>
                      <p>{a.category} • {a.skills}</p>
                      <p>{a.bio}</p>
                      <p>Services: {a.services.join(', ')} • {a.date}</p>
                      {a.portfolio && <p>Portfolio: {a.portfolio}</p>}
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={a.status} />
                      <button className="mini-btn" onClick={() => setApplicationStatus(a.id, 'Approved')}>Approve</button>
                      <button className="mini-btn danger" onClick={() => setApplicationStatus(a.id, 'Rejected')}>Reject</button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {adminTab === 'requests' && (
            <>
              <h3>Enrollment Requests</h3>
              {enrollments.length === 0 ? <p className="empty-text">None yet.</p> :
                enrollments.map((r) => requestRow('enrollments', r, r.title))}
              <h3 style={{ marginTop: 24 }}>Product Order Requests</h3>
              {orders.length === 0 ? <p className="empty-text">None yet.</p> :
                orders.map((r) => requestRow('orders', r, `${r.productName} × ${r.quantity}`))}
              <h3 style={{ marginTop: 24 }}>Collaboration Requests</h3>
              {collabRequests.length === 0 ? <p className="empty-text">None yet.</p> :
                collabRequests.map((r) => requestRow('collab_requests', r, r.title))}
            </>
          )}

          {adminTab === 'users' && (
            <>
              <h3>Manage Users</h3>
              {otherUsers.length === 0 ? (
                <p className="empty-text">No other registered users yet.</p>
              ) : (
                otherUsers.map((u) => (
                  <div className="list-row" key={u.id}>
                    <div>
                      <h4>{u.fullName || '(no name)'}{u.role === 'admin' ? ' • Admin' : ''}</h4>
                      <p>{u.email} • Joined {u.joined}</p>
                    </div>
                    <div className="row-actions">
                      {u.suspended && <StatusBadge status="Suspended" />}
                      <button className="mini-btn" onClick={() => toggleSuspend(u)}>
                        {u.suspended ? 'Reinstate' : 'Suspend'}
                      </button>
                      <button className="mini-btn danger" onClick={() => deleteUser(u)}>Delete</button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {adminTab === 'listings' && (
            <>
              <h3>Manage Listings</h3>
              <h4>Classes</h4>
              {classes.map((c) => (
                <div className="list-row" key={c.id}>
                  <div>
                    <h4>{c.emoji} {c.title}</h4>
                    <p>{creatorName(c.creatorId)} • ₹{c.fee}</p>
                  </div>
                  <div className="row-actions">
                    <StatusBadge status={c.hidden ? 'Hidden' : 'Live'} />
                    <button className="mini-btn" onClick={() => toggleHidden('class', c)}>
                      {c.hidden ? 'Show' : 'Hide'}
                    </button>
                    <button className="mini-btn danger" onClick={() => deleteListing('class', c.id)}>Delete</button>
                  </div>
                </div>
              ))}
              <h4 style={{ marginTop: 20 }}>Products</h4>
              {products.map((p) => (
                <div className="list-row" key={p.id}>
                  <div>
                    <h4>{p.emoji} {p.name}</h4>
                    <p>{creatorName(p.creatorId)} • ₹{p.price}</p>
                  </div>
                  <div className="row-actions">
                    <StatusBadge status={p.hidden ? 'Hidden' : 'Live'} />
                    <button className="mini-btn" onClick={() => toggleHidden('product', p)}>
                      {p.hidden ? 'Show' : 'Hide'}
                    </button>
                    <button className="mini-btn danger" onClick={() => deleteListing('product', p.id)}>Delete</button>
                  </div>
                </div>
              ))}
            </>
          )}

          {adminTab === 'reports' && (
            <>
              <h3>Manage Reports</h3>
              {reports.length === 0 ? (
                <p className="empty-text">No reports submitted.</p>
              ) : (
                reports.map((r) => (
                  <div className="list-row" key={r.id}>
                    <div>
                      <h4>{r.targetType}: {r.targetName}</h4>
                      <p>{r.reason}</p>
                      <p>Reported by {r.by} • {r.date}</p>
                    </div>
                    <div className="row-actions">
                      <StatusBadge status={r.status} />
                      <button className="mini-btn" onClick={() => setReportStatus(r.id, 'Resolved')}>Resolve</button>
                      <button className="mini-btn danger" onClick={() => setReportStatus(r.id, 'Dismissed')}>Dismiss</button>
                    </div>
                  </div>
                ))
              )}
            </>
          )}

          {adminTab === 'categories' && (
            <>
              <h3>Manage Categories</h3>
              <form className="inline-form" onSubmit={handleAddCategory}>
                <input type="text" name="icon" placeholder="Icon (emoji)" maxLength="4" />
                <input type="text" name="name" placeholder="New category name" required />
                <button type="submit" className="primary-btn">Add Category</button>
              </form>
              {categories.map((c) => (
                <div className="list-row" key={c.name}>
                  <div><h4>{c.icon} {c.name}</h4></div>
                  <div className="row-actions">
                    <button className="mini-btn danger" onClick={() => removeCategory(c.name)}>Remove</button>
                  </div>
                </div>
              ))}
            </>
          )}

          {adminTab === 'activity' && (
            <>
              <h3>Platform Activity</h3>
              {activity.length === 0 ? (
                <p className="empty-text">No activity yet.</p>
              ) : (
                activity.map((a) => (
                  <div className="list-row" key={a.id}>
                    <div><p>{a.text}</p></div>
                    <div className="row-actions"><small>{a.time}</small></div>
                  </div>
                ))
              )}
              <h3 style={{ marginTop: 24 }}>Contact Messages</h3>
              {messages.length === 0 ? (
                <p className="empty-text">No messages yet.</p>
              ) : (
                messages.map((m) => (
                  <div className="list-row" key={m.id}>
                    <div>
                      <h4>{m.name} ({m.email})</h4>
                      <p>{m.text}</p>
                    </div>
                    <div className="row-actions"><small>{m.date}</small></div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </section>
    )
  }

  /* ============================== FOOTER ============================== */

  const renderFooter = () => (
    <footer className="footer" id="contact">
      <div className="footer-content">
        <div className="footer-brand">
          <h2>ArtConnect<span>.</span></h2>
          <p>Every Talent Deserves an Opportunity.</p>
          <p>A creative space to teach, sell, learn and collaborate with talented people.</p>
        </div>

        <div className="footer-links">
          <h3>Explore</h3>
          <a href="#home" onClick={linkClick('home')}>Home</a>
          <a href="#creators" onClick={linkClick('creators')}>Creators</a>
          <a href="#about" onClick={linkClick('about')}>About Us</a>
          <a href="#contact" onClick={linkClick('contact')}>Contact</a>
        </div>

        <div className="footer-links">
          <h3>Our Platform</h3>
          <a href="#learn" onClick={linkClick('learn')}>Learn</a>
          <a href="#teach" onClick={linkClick('teach')}>Teach</a>
          <a href="#sell" onClick={linkClick('sell')}>Sell</a>
          <a href="#collaborate" onClick={linkClick('collaborate')}>Collaborate</a>
        </div>
      </div>

      <div className="footer-bottom">
        <p>© 2026 ArtConnect. All rights reserved.</p>
        <p>Made for creators across India 🇮🇳</p>
      </div>
    </footer>
  )

  /* ============================== RENDER ============================== */

  // Friendly screen if the .env file has not been filled in yet
  if (!isConfigured) {
    return (
      <div style={{ maxWidth: 640, margin: '80px auto', padding: 24, fontFamily: 'DM Sans, sans-serif' }}>
        <h1 style={{ color: '#5534a5' }}>ArtConnect needs its backend keys</h1>
        <p style={{ margin: '16px 0', lineHeight: 1.7 }}>
          Create a file named <code>.env</code> in your project root (next to package.json) with:
        </p>
        <pre style={{ background: '#f3eeff', padding: 16, borderRadius: 10, overflowX: 'auto' }}>
{`VITE_SUPABASE_URL=https://YOUR-PROJECT-ID.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR-ANON-PUBLIC-KEY`}
        </pre>
        <p style={{ marginTop: 16, lineHeight: 1.7 }}>
          Then stop and restart <code>npm run dev</code>.
        </p>
      </div>
    )
  }

  if (!authReady || !dataLoaded) {
    return (
      <div style={{ textAlign: 'center', padding: '120px 20px', fontFamily: 'DM Sans, sans-serif', color: '#5534a5' }}>
        <h2>ArtConnect<span style={{ color: '#3b82f6' }}>.</span></h2>
        <p style={{ marginTop: 12 }}>Loading…</p>
      </div>
    )
  }

  return (
    <div className="app">
      {renderNavbar()}

      {view === 'home' && renderHome()}
      {view === 'creators' && renderCreators()}
      {view === 'learn' && renderLearn()}
      {view === 'teach' && renderTeach()}
      {view === 'sell' && renderSell()}
      {view === 'collaborate' && renderCollaborate()}
      {view === 'about' && renderAbout()}
      {view === 'contact' && renderContact()}
      {view === 'dashboard' && renderDashboard()}
      {view === 'admin' && renderAdmin()}

      {renderFooter()}
      {renderModal()}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
