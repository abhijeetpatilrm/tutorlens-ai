/**
 * Prisma Seed Script
 * Initializes database with sample data for development
 * 
 * Run once per setup with: npx prisma db seed
 */

const { PrismaClient } = require('@prisma/client')

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // Clean existing data (development only!)
  if (process.env.NODE_ENV !== 'production') {
    console.log('Clearing existing data...')
    await prisma.healthCheckLog.deleteMany({})
    await prisma.auditLog.deleteMany({})
    await prisma.evaluation.deleteMany({})
    await prisma.conversationMessage.deleteMany({})
    await prisma.session.deleteMany({})
    console.log('✓ Database cleared')
  }

  // Create sample session for testing
  const session = await prisma.session.create({
    data: {
      sessionId: 'test-session-001',
      ipAddress: '127.0.0.1',
      metadata: {
        source: 'seed',
        created_at: new Date().toISOString(),
      },
    },
  })

  console.log(`✓ Created sample session: ${session.sessionId}`)

  // Add sample conversation messages
  const messages = [
    {
      role: 'user',
      content: 'Tell me about your teaching philosophy.',
    },
    {
      role: 'ai',
      content:
        'I believe in making complex concepts clear and accessible. My teaching philosophy centers on meeting students where they are and building from there.',
    },
    {
      role: 'user',
      content: 'Can you provide an example of how you apply this?',
    },
    {
      role: 'ai',
      content:
        'Absolutely. When teaching calculus, I start with intuitive understanding before moving to formal definitions. For instance, I use animations and real-world examples to show why derivatives matter before proving the limit definition.',
    },
  ]

  for (let i = 0; i < messages.length; i++) {
    await prisma.conversationMessage.create({
      data: {
        sessionId: session.sessionId,
        role: messages[i].role,
        content: messages[i].content,
        sequence: i + 1,
        latencyMs: Math.random() * 2000 + 500,
      },
    })
  }

  console.log(`✓ Added ${messages.length} sample messages`)

  // Add sample evaluation
  const evaluation = await prisma.evaluation.create({
    data: {
      sessionId: session.sessionId,
      clarityScore: 8.5,
      patienceScore: 9.0,
      warmthScore: 8.0,
      teachingScore: 8.5,
      overallScore: 8.5,
      recommendation: 'strongly_recommend',
      strengths: [
        'Excellent ability to explain complex concepts',
        'Patient and encouraging tone',
        'Uses real-world examples effectively',
      ],
      improvements: [
        'Could include more interactive exercises',
        'Encourage more student questions upfront',
      ],
      summary:
        'This candidate demonstrates strong teaching abilities with clear communication and genuine patience. Their approach to breaking down complex topics is exemplary.',
      evaluatorModel: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
    },
  })

  console.log(`✓ Created sample evaluation with score: ${evaluation.overallScore}`)

  // Add audit log entries
  await prisma.auditLog.create({
    data: {
      sessionId: session.sessionId,
      eventType: 'session_created',
      eventData: { source: 'seed_script' },
    },
  })

  await prisma.auditLog.create({
    data: {
      sessionId: session.sessionId,
      eventType: 'evaluation_generated',
      eventData: { recommendation: evaluation.recommendation },
    },
  })

  console.log('✓ Created audit log entries')

  console.log('✅ Database seeded successfully!')
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
