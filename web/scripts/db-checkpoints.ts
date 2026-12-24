import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const rows = await prisma.$queryRawUnsafe<{ checkpoints: bigint; writes: bigint; blobs: bigint; migrations: bigint }[]>(
    'SELECT (SELECT count(*) FROM checkpoints) AS checkpoints, (SELECT count(*) FROM checkpoint_writes) AS writes, (SELECT count(*) FROM checkpoint_blobs) AS blobs, (SELECT count(*) FROM checkpoint_migrations) AS migrations'
  )
  console.log('CHECKPOINTS ' + JSON.stringify(rows, (_, value) => (typeof value === 'bigint' ? value.toString() : value)))
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
