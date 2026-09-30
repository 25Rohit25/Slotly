import { PrismaClient, Role } from '@prisma/client';
import { hash } from 'bcryptjs';
import { DateTime } from 'luxon';

if (process.env.SEED_DEMO !== 'true') throw new Error('Set SEED_DEMO=true to create fictional demo data');
if (!process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 12) throw new Error('Set DEMO_PASSWORD to at least 12 characters');

const prisma = new PrismaClient();
const practices = [
  { email: 'demo.family@slotly.local', businessName: 'Northline Family Clinic', specialty: 'Family medicine', bio: 'A fictional demo practice offering everyday health consultations and thoughtful follow-up care. No real clinical services are provided.', city: 'Bengaluru', service: 'General consultation', pricePaise: 90000, durationMinutes: 30 },
  { email: 'demo.mind@slotly.local', businessName: 'Stillwater Wellness', specialty: 'Wellness', bio: 'A fictional demo space for one-to-one wellbeing conversations. This listing illustrates the booking flow and is not a real provider.', city: 'Mumbai', service: 'Wellbeing consultation', pricePaise: 120000, durationMinutes: 45 },
  { email: 'demo.skin@slotly.local', businessName: 'Alto Skin Studio', specialty: 'Dermatology', bio: 'A fictional demo studio showing how specialist appointments can be scheduled. This is sample content, not medical advice.', city: 'Delhi', service: 'Skin consultation', pricePaise: 150000, durationMinutes: 30 },
];

async function main() {
  const passwordHash = await hash(process.env.DEMO_PASSWORD!, 12);
  for (const practice of practices) {
    const user = await prisma.user.upsert({ where: { email: practice.email }, update: {}, create: { email: practice.email, firstName: 'Demo', lastName: 'Provider', role: Role.PROVIDER, passwordHash } });
    const provider = await prisma.providerProfile.upsert({ where: { userId: user.id }, update: {}, create: { userId: user.id, businessName: practice.businessName, specialty: practice.specialty, bio: practice.bio, city: practice.city, timezone: 'Asia/Kolkata', isPublished: true } });
    let service = await prisma.service.findFirst({ where: { providerId: provider.id, name: practice.service } });
    if (!service) service = await prisma.service.create({ data: { providerId: provider.id, name: practice.service, durationMinutes: practice.durationMinutes, pricePaise: practice.pricePaise } });
    for (let day = 1; day <= 6; day++) {
      const date = DateTime.now().setZone('Asia/Kolkata').plus({ days: day }).startOf('day');
      if (date.weekday > 5) continue;
      for (const hour of [9, 10, 11, 14, 15, 16]) {
        const start = date.plus({ hours: hour });
        const end = start.plus({ minutes: service.durationMinutes });
        await prisma.slot.upsert({ where: { providerId_startTime_endTime: { providerId: provider.id, startTime: start.toUTC().toJSDate(), endTime: end.toUTC().toJSDate() } }, update: {}, create: { providerId: provider.id, serviceId: service.id, startTime: start.toUTC().toJSDate(), endTime: end.toUTC().toJSDate() } });
      }
    }
  }
  console.log('Seeded fictional Slotly demo providers.');
}

main().finally(async () => { await prisma.$disconnect(); });
