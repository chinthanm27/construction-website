// Snapshot of the content published on anugrahaconstructions.in (26 Dec 2026).
// It shows instantly; live data from the same API replaces it as soon as it loads.
export const API = 'https://anugraha-api.onrender.com';

export const content = {
  settings: {
    totalProjects: 21, completedProjects: 3, happyClients: 17, yearsExperience: 6,
    heroHeadline: 'We convert dreams into reality',
    heroSubtitle: 'Premium construction solutions powered by smart technology.',
    overviewTitle: 'Measured delivery. Elevated living.',
    overviewDescription: 'A concise view of scale, trust, and delivery discipline across premium residential and commercial assets.',
    ownerPhone: '+91 97430 42978', officePhone: '+91 82175 85387', whatsappNumber: '919743042978',
    officeName: 'Shivakripa Building', officeAddress: 'APMC Road, near City Hospital, Puttur, Karnataka 574201',
    mapsUrl: 'https://maps.app.goo.gl/eFWv8LbsT6YXw1VH8',
    googleReviewUrl: 'https://maps.app.goo.gl/DwgTLeeBMbqcQ1Ju6',
    instagramUrl: 'https://instagram.com/anugrahaconstruction_',
    galleryImages: [], faqs: [],
  },
  projects: [
    {
      id: 4, slug: 'maril-anugraha', title: 'Maril Anugraha', status: 'completed', category: 'Residential', location: 'Maril', value: '7600000',
      startDate: '2023-06-16', endDate: '2023-06-16', featured: true, imageUrl: '/images/maril-anugraha.webp',
      description: 'Residential house for sale near darbe puttur\n-Premium modern design residential house.\n-0.9 km from darbe\n-1940 sq ft house\n-5 cents land\n-3 bhk with attached bathroom\n-Car Parking provided\n-24*7 water supply with gated community.\n-street lights, 9m wide road provided.\n-underground sump and overhead tank\n-East facing house.\n-Interlock, compound will be provided.\n-Kitchen cabinet\n-False ceiling\n-All bank loan facility available',
    },
    { id: 2, slug: 'keduvadka-site', title: 'Keduvadka site', status: 'completed', category: 'Residential', location: 'Keduvadka', value: '5200000', startDate: '2026-04-20', endDate: '2026-04-20', featured: true, imageUrl: '/images/keduvadka.webp', description: 'Residential 3 bhk house' },
  ],
  ongoing: [],
  services: [
    { id: 1, title: 'Interior design', description: "Transform your space into a perfect blend of style, comfort, and functionality with Anugraha Constructions' Interior Design services. We create elegant and personalized interiors for homes, apartments, villas, offices, and commercial spaces that reflect your lifestyle and vision.", features: ['Customized Interior Design Solutions', 'Modular Kitchen Design & Installation', 'Living Room & Bedroom Interiors', 'False Ceiling & Lighting Design', 'Wardrobes & Storage Solutions', 'TV Units & Entertainment Walls'] },
    { id: 2, title: 'Residential Construction', description: 'Build your dream home with confidence. We specialize in designing and constructing modern, durable, and customized residential spaces that reflect your lifestyle. From planning and approvals to final handover, we ensure quality craftsmanship, timely delivery, and complete transparency throughout the construction process.', features: ['Custom Home Design', 'Villa Construction', 'Luxury Home Construction', 'Modern Architectural Planning', 'Site Survey & Planning', 'Foundation & Structural Works', 'RCC Framed Construction', 'Brickwork & Masonry', 'Roofing Solutions', 'Electrical Installation', 'Plumbing Installation'] },
    { id: 3, title: 'Architectural Design', description: 'Our architects create innovative, aesthetically pleasing, and functional designs tailored to your vision and budget.', features: ['Floor Plans', 'Elevation Design', '3D Exterior Views', 'Space Planning', 'Vastu Consultation', 'Modern & Contemporary Designs', 'Structural Drawings', 'Building Approval Drawings', 'Landscape Planning', 'Design Consultation'] },
    { id: 4, title: 'Renovation & Remodeling', description: 'Upgrade your property with our professional renovation services that improve appearance, comfort, and functionality.', features: ['Home Renovation', 'Office Renovation', 'Kitchen Remodeling', 'Bathroom Remodeling', 'Structural Repairs', 'Flooring Replacement', 'Painting & Finishing', 'Ceiling Renovation', 'Waterproofing', 'Property Value Enhancement'] },
  ],
  team: [{ id: 1, name: 'Yagnesh', role: 'Assistant Engineer', bio: 'Technical professional who supports senior engineers in planning, designing, and executing engineering projects across civil.', avatarUrl: '/images/yagnesh.webp' }],
  testimonials: [{ id: 2, clientName: 'Mahesh', clientTitle: 'Villa owner', rating: 5, message: 'From planning to final handover, the professionalism of Anugraha Constructions was outstanding. They understood our requirements perfectly and transformed our vision into a beautiful home. Their commitment to quality and customer satisfaction is truly impressive' }],
};

// Fetch everything the public homepage uses. A failed call keeps the snapshot for that part.
export async function loadLive() {
  const get = async path => {
    const r = await fetch(API + path, { cache: 'no-store', signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error(r.status);
    return r.json();
  };
  const [settings, projects, ongoing, services, team, testimonials] = await Promise.allSettled(
    ['/api/settings', '/api/projects/featured', '/api/projects/ongoing', '/api/services', '/api/team', '/api/testimonials'].map(get));
  const list = (r, old) => (r.status === 'fulfilled' && Array.isArray(r.value) ? r.value : old);
  const next = { ...content };
  if (settings.status === 'fulfilled' && settings.value) {
    const set = Object.fromEntries(Object.entries(settings.value).filter(([, v]) => v !== null && v !== ''));
    next.settings = { ...content.settings, ...set };
  }
  // Use the bundled, optimised copy of a photo we already have
  const local = { 'maril-anugraha': 'project-1782113522596' };
  next.projects = list(projects, content.projects).map(p => {
    const known = content.projects.find(q => q.slug === p.slug);
    return known && local[p.slug] && String(p.imageUrl).includes(local[p.slug]) ? { ...p, imageUrl: known.imageUrl } : p;
  });
  next.ongoing = list(ongoing, content.ongoing);
  next.services = list(services, content.services);
  next.team = list(team, content.team);
  next.testimonials = list(testimonials, content.testimonials);
  return next;
}
