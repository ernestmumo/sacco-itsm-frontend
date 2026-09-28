import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

async function main() {
  // Check if developers already exist
  const existing = await prisma.user.count({ where: { role: 'DEVELOPER' } });
  if (existing > 0) {
    console.log("Developers already exist!");
    return;
  }

  await prisma.user.create({
    data: {
      name: 'E. Njoroge',
      email: 'enjoroge@sacco.com',
      role: 'DEVELOPER'
    }
  });

  await prisma.user.create({
    data: {
      name: 'Alice Backend',
      email: 'alice@sacco.com',
      role: 'DEVELOPER'
    }
  });

  console.log('Successfully created E. Njoroge and Alice Backend!');
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
