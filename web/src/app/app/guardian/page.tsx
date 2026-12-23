import { redirect } from 'next/navigation'

export default function GuardianRootPage() {
  redirect('/app/guardian/dashboard')
}
