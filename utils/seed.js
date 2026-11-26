const bcrypt = require('bcryptjs');
const { connectDB, getDb } = require('../config/db');

const seedData = async () => {
  try {
    await connectDB();
    const db = getDb();

    console.log('🌱 Starting database seed for HireLoop Platform...');

    // 1. Seed Users (Admin, Owner, Customer)
    const salt = await bcrypt.genSalt(10);
    const adminPassword = await bcrypt.hash('Admin123', salt);
    const ownerPassword = await bcrypt.hash('Owner123', salt);
    const customerPassword = await bcrypt.hash('Customer123', salt);

    const initialUsers = [
      {
        name: 'Super Admin',
        email: 'admin@rentalhub.com',
        password: adminPassword,
        role: 'admin',
        image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80',
        phone: '+1 (555) 019-2834',
        address: '742 Evergreen Terrace, Tech District',
        createdAt: new Date('2026-10-01'),
      },
      {
        name: 'Robert Equipment Owner',
        email: 'owner@rentalhub.com',
        password: ownerPassword,
        role: 'owner',
        image: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80',
        phone: '+1 (555) 345-6789',
        address: '12 Industrial Way, Sector 4',
        createdAt: new Date('2026-10-05'),
      },
      {
        name: 'Jessica Renter',
        email: 'customer@rentalhub.com',
        password: customerPassword,
        role: 'customer',
        image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80',
        phone: '+1 (555) 987-6543',
        address: '450 Downtown Blvd, Suite 12',
        createdAt: new Date('2026-10-10'),
      },
    ];

    for (const u of initialUsers) {
      const exists = await db.collection('users').findOne({ email: u.email });
      if (!exists) {
        await db.collection('users').insertOne(u);
        console.log(`  Added user: ${u.email} [${u.role}]`);
      }
    }

    // 2. Seed Equipment
    const equipmentCount = await db.collection('equipment').countDocuments({});
    if (equipmentCount === 0) {
      const sampleEquipment = [
        {
          name: 'Caterpillar 320D Hydraulic Excavator',
          category: 'Construction Equipment',
          description: 'High performance 20-ton tracked excavator suitable for trenching, bulk earthmoving, foundation digging, and heavy demolition works.',
          rentalPrice: 350,
          rentalType: 'Daily',
          location: 'Dhaka, Bangladesh',
          availableQuantity: 3,
          condition: 'Excellent',
          brand: 'Caterpillar',
          model: 'CAT 320D-2',
          image: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
          images: [
            'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=800&q=80',
            'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
          ],
          rentalTerms: 'Fuel not included in rental base price. Operator available upon request. Mandatory insurance fee applies.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-15'),
        },
        {
          name: 'Sony FX6 Full-Frame Cinema Camera Kit',
          category: 'Photography Equipment',
          description: 'Professional 4K cinema camera package with 24-70mm GM lens, 3x V-mount batteries, dual 160GB CFexpress cards, and heavy-duty carbon tripod.',
          rentalPrice: 120,
          rentalType: 'Daily',
          location: 'Chittagong, Bangladesh',
          availableQuantity: 4,
          condition: 'Like New',
          brand: 'Sony',
          model: 'ILME-FX6VK',
          image: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Requires equipment security deposit. All glass must be inspected upon pickup. Return with cleaned sensors.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-18'),
        },
        {
          name: 'John Deere 5075E 4WD Utility Tractor',
          category: 'Agriculture Equipment',
          description: '75-horsepower utility tractor equipped with front loader attachment, rotavator, and dual hydraulic remote valves for versatile farm duties.',
          rentalPrice: 180,
          rentalType: 'Daily',
          location: 'Sylhet, Bangladesh',
          availableQuantity: 2,
          condition: 'Good',
          brand: 'John Deere',
          model: '5075E Heavy Duty',
          image: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Suitable for dry and wet farming. Delivered to regional depots. Regular greasing required for extended rentals.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-20'),
        },
        {
          name: 'Isuzu NPR 5-Ton Commercial Dump Truck',
          category: 'Vehicles & Transportation',
          description: 'Reliable 5-ton tipper dump truck engineered for sand, aggregate, construction debris transportation, and regional site logistics.',
          rentalPrice: 220,
          rentalType: 'Daily',
          location: 'Dhaka, Bangladesh',
          availableQuantity: 5,
          condition: 'Excellent',
          brand: 'Isuzu',
          model: 'NPR 75 Tipper',
          image: 'https://images.unsplash.com/photo-1601584115197-04ecc0da31d7?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Commercial driver license verification required. Tolls and bridge permits borne by renter.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-22'),
        },
        {
          name: 'DJI Inspire 3 Drone Cinema Rig',
          category: 'Photography Equipment',
          description: 'Full-frame 8K aerial cinema system with dual pilot control, RTK centimeter-accurate positioning, and ProRes RAW recording capability.',
          rentalPrice: 290,
          rentalType: 'Daily',
          location: 'Dhaka, Bangladesh',
          availableQuantity: 2,
          condition: 'Like New',
          brand: 'DJI',
          model: 'Inspire 3 8K',
          image: 'https://images.unsplash.com/photo-1527977966376-1c8408f9f108?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'FAA / CAAB certified commercial drone pilot license required before dispatch.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-25'),
        },
        {
          name: 'Yamaha DZR15 Line Array Sound & Stage Package',
          category: 'Event Equipment',
          description: '10,000-watt bi-amped concert sound system including 4x active DZR15 tops, 2x DXS18XLF subwoofers, and digital mixer rack.',
          rentalPrice: 195,
          rentalType: 'Daily',
          location: 'Dhaka, Bangladesh',
          availableQuantity: 3,
          condition: 'Excellent',
          brand: 'Yamaha',
          model: 'DZR Pro Series',
          image: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Sound technician setup included for local corporate events and private gatherings.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-10-28'),
        },
        {
          name: 'Fluke Ti480 PRO Industrial Thermal Imager',
          category: 'Electronics',
          description: '640x480 high resolution thermal infrared camera for electrical diagnostics, HVAC inspection, and predictive mechanical failure analysis.',
          rentalPrice: 85,
          rentalType: 'Daily',
          location: 'Gazipur, Bangladesh',
          availableQuantity: 4,
          condition: 'Excellent',
          brand: 'Fluke',
          model: 'Ti480 PRO',
          image: 'https://images.unsplash.com/photo-1581092335397-9583fe92d232?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Includes NIST calibration certificate, macro lens, SmartView analysis desktop software suite.',
          status: 'approved',
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-11-01'),
        },
        {
          name: 'Komatsu WA380-8 Heavy Wheel Loader',
          category: 'Construction Equipment',
          description: '4.5 cubic yard heavy wheel loader designed for quarry management, gravel loading, concrete batching plants, and bulk material handling.',
          rentalPrice: 420,
          rentalType: 'Daily',
          location: 'Narayanganj, Bangladesh',
          availableQuantity: 2,
          condition: 'Good',
          brand: 'Komatsu',
          model: 'WA380-8',
          image: 'https://images.unsplash.com/photo-1581094288338-2314dddb7ece?auto=format&fit=crop&w=800&q=80',
          rentalTerms: 'Daily 8-hour engine meter limit. Additional hourly overtime rates apply.',
          status: 'pending', // Pending approval for admin review testing
          ownerEmail: 'owner@rentalhub.com',
          ownerName: 'Robert Equipment Owner',
          createdAt: new Date('2026-11-05'),
        },
      ];

      await db.collection('equipment').insertMany(sampleEquipment);
      console.log(`  Seeded ${sampleEquipment.length} equipment items.`);
    }

    console.log('✅ Database seed completed successfully!');
  } catch (error) {
    console.error('❌ Database seed error:', error.message);
  }
};

module.exports = { seedData };

if (require.main === module) {
  seedData().then(() => process.exit(0));
}
