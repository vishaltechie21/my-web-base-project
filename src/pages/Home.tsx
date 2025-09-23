import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../supabase/lib/supabase'

export default function Home() {
  const navigate = useNavigate()
  const [email, setEmail] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const currentEmail = data.user?.email ?? null
      setEmail(currentEmail)
    })
  }, [])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/login')
  }

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-semibold">Welcome</h1>
      {email ? (
        <div className="flex items-center gap-3">
          <span className="text-sm opacity-80">Signed in as {email}</span>
          <button onClick={handleLogout} className="rounded bg-gray-900 px-3 py-1 text-sm text-white hover:bg-black">Logout</button>
        </div>
      ) : (
        <div className="text-sm">
          <Link to="/login" className="text-blue-700 hover:underline">Log in</Link> or{' '}
          <Link to="/signup" className="text-blue-700 hover:underline">Create an account</Link>
        </div>
      )}
    </div>
  )
}


