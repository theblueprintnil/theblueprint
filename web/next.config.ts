import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: '/dashboard', destination: '/app/dashboard', permanent: true },
      { source: '/dashboard/athlete', destination: '/app/dashboard', permanent: true },
      { source: '/dashboard/athlete/deals', destination: '/app/deals', permanent: true },
      { source: '/dashboard/athlete/earnings', destination: '/app/earnings', permanent: true },
      {
        source: '/dashboard/athlete/profile/edit',
        destination: '/app/brand/profile',
        permanent: true,
      },
      { source: '/dashboard/billing', destination: '/app/brands/billing', permanent: true },
      { source: '/dashboard/brand', destination: '/app/brands', permanent: true },
      { source: '/dashboard/brand/athletes', destination: '/app/brands/athletes', permanent: true },
      {
        source: '/dashboard/brand/campaigns/new',
        destination: '/app/brands/campaigns/new',
        permanent: true,
      },
      {
        source: '/dashboard/brand/compliance',
        destination: '/app/brands/compliance',
        permanent: true,
      },
      {
        source: '/dashboard/brand/deals/:path*',
        destination: '/app/brands/deals/:path*',
        permanent: true,
      },
      { source: '/dashboard/brand/payouts', destination: '/app/brands/payouts', permanent: true },
      { source: '/admin', destination: '/platform-admin', permanent: true },
      { source: '/admin/dashboard', destination: '/platform-admin', permanent: true },
      { source: '/admin/:path*', destination: '/platform-admin/:path*', permanent: true },
      { source: '/app/brand', destination: '/app/brand/profile', permanent: true },
      { source: '/app/agency/team', destination: '/app/settings/team', permanent: true },
      { source: '/onboarding', destination: '/onboarding/workspace-type', permanent: false },
    ]
  },
}

export default nextConfig
