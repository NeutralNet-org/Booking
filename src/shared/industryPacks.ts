export type IndustryPackKey =
  | 'TATTOO_PIERCING'
  | 'BARBERSHOP'
  | 'HAIR_BEAUTY_SALON'
  | 'SPA_WELLNESS'
  | 'NAIL_AESTHETICS';

export interface PackServiceTemplate {
  categoryName: string;
  name: string;
  description: string;
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  price: number;
  requiresIntake: boolean;
  intakePrompt?: string;
  requiresArtUpload: boolean;
  imageUrl: string;
}

export interface PackStaffTemplate {
  name: string;
  roleTitle: string;
  bio: string;
  avatarUrl: string;
}

export interface IndustryPackConfig {
  key: IndustryPackKey;
  label: string;
  tagline: string;
  description: string;
  depositType: 'PERCENTAGE' | 'FIXED';
  depositValue: number;
  cancellationWindowHrs: number;
  cancellationPolicy: string;
  themeConfig: {
    primaryColor: string;
    accentColor: string;
    surfaceStyle: 'dark-luxury' | 'obsidian-gold' | 'rose-velvet' | 'emerald-zen' | 'clinical-pearl';
    fontHeading: string;
    heroBadge: string;
  };
  categories: { name: string; description: string; sortOrder: number }[];
  services: PackServiceTemplate[];
  staff: PackStaffTemplate[];
}

export const INDUSTRY_PACKS: Record<IndustryPackKey, IndustryPackConfig> = {
  TATTOO_PIERCING: {
    key: 'TATTOO_PIERCING',
    label: 'Tattoo & Piercing Studio',
    tagline: 'Bespoke Fine-Line, Blackwork & Curated Body Piercing',
    description:
      'World-class custom tattoo artistry and medical-grade titanium piercing. Mandatory artist consultation, reference artwork upload, and sterile skin intake.',
    depositType: 'PERCENTAGE',
    depositValue: 30,
    cancellationWindowHrs: 48,
    cancellationPolicy:
      'All tattoo & piercing booking deposits (30%) are non-refundable within 48 hours of your scheduled session to compensate artists for custom stencil preparation.',
    themeConfig: {
      primaryColor: '#8b5cf6',
      accentColor: '#f43f5e',
      surfaceStyle: 'dark-luxury',
      fontHeading: 'Playfair Display',
      heroBadge: 'Custom Ink & Sterile Piercing Studio',
    },
    categories: [
      { name: 'Custom Tattoo Sessions', description: 'Bespoke artwork designed with your resident artist', sortOrder: 1 },
      { name: 'Flash Pieces & Fine Line', description: 'Pre-drawn studio flash and minimalist fine-line work', sortOrder: 2 },
      { name: 'Luxury Body Piercing', description: 'Implant-grade titanium & 14k solid gold anatomical piercing', sortOrder: 3 },
    ],
    services: [
      {
        categoryName: 'Custom Tattoo Sessions',
        name: 'Half-Day Custom Tattoo Session (3 Hours)',
        description: 'Includes stencil sizing, skin prep, 3 hours of needle time, and second-skin aftercare wrap.',
        durationMin: 180,
        bufferBeforeMin: 15,
        bufferAfterMin: 20,
        price: 450,
        requiresIntake: true,
        intakePrompt: 'Describe placement, approximate size in inches/cm, style (e.g., Blackwork, Realism, Fine-Line), and skin sensitivities.',
        requiresArtUpload: true,
        imageUrl: 'https://images.unsplash.com/photo-1598371839696-5c5bb00bdc28?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Flash Pieces & Fine Line',
        name: 'Fine-Line Flash Piece (Up to 3 inches)',
        description: 'Delicate single-needle or micro-shaded flash piece on forearm, wrist, ankle, or collarbone.',
        durationMin: 60,
        bufferBeforeMin: 10,
        bufferAfterMin: 15,
        price: 160,
        requiresIntake: true,
        intakePrompt: 'Specify flash number or motif and body placement.',
        requiresArtUpload: true,
        imageUrl: 'https://images.unsplash.com/photo-1562962230-16e4623d36e6?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Luxury Body Piercing',
        name: 'Curated Ear Constellation Piercing',
        description: 'Anatomical ear mapping + 2 sterile titanium piercings (Helix, Conch, Tragus, or Lobe).',
        durationMin: 45,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 110,
        requiresIntake: true,
        intakePrompt: 'Confirm no blood-thinning medication in the past 24 hours and note desired ear placement.',
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80',
      },
    ],
    staff: [
      {
        name: 'Vance Sterling',
        roleTitle: 'Lead Blackwork & Realism Artist',
        bio: '11+ years specializing in high-contrast black & grey realism and custom sleeve composition.',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      },
      {
        name: 'Sora Takahashi',
        roleTitle: 'Fine-Line & Botanical Specialist',
        bio: 'Micro-illustrative botanical and geometric fine-line specialist trained in Tokyo and London.',
        avatarUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },

  BARBERSHOP: {
    key: 'BARBERSHOP',
    label: 'Barbershop & Grooming Lounge',
    tagline: 'Precision Fades, Straight-Razor Shaves & Executive Grooming',
    description:
      'Classic heritage barbering meets modern architectural cuts. Guaranteed chair slots with zero wait time and complimentary espresso or single-malt.',
    depositType: 'FIXED',
    depositValue: 15,
    cancellationWindowHrs: 12,
    cancellationPolicy:
      'A fixed $15 chair guarantee deposit is required to lock your barber slot and is deducted from your final bill.',
    themeConfig: {
      primaryColor: '#d97706',
      accentColor: '#f59e0b',
      surfaceStyle: 'obsidian-gold',
      fontHeading: 'Playfair Display',
      heroBadge: 'Master Barbershop & Gentlemen Lounge',
    },
    categories: [
      { name: 'Signature Cuts & Fades', description: 'Precision scissor work and seamless skin fades', sortOrder: 1 },
      { name: 'Hot Towel Shaves & Beard Sculpting', description: 'Straight-razor rituals and beard architecture', sortOrder: 2 },
      { name: 'Executive Packages', description: 'Full transformation packages for discerning clients', sortOrder: 3 },
    ],
    services: [
      {
        categoryName: 'Signature Cuts & Fades',
        name: 'Executive Skin Fade & Style',
        description: 'Consultation, precision taper or zero fade, invigorating scalp wash, and matte pomade finish.',
        durationMin: 45,
        bufferBeforeMin: 0,
        bufferAfterMin: 5,
        price: 55,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Hot Towel Shaves & Beard Sculpting',
        name: 'Italian Hot Towel Straight-Razor Shave',
        description: 'Three essential-oil steamed towels, rich sandalwood lather, double-pass straight razor shave, and cold stone seal.',
        durationMin: 30,
        bufferBeforeMin: 0,
        bufferAfterMin: 5,
        price: 45,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Executive Packages',
        name: 'The Sovereign Cut, Beard & Charcoal Facial',
        description: 'Complete haircut, razor-lined beard sculpt, black charcoal pore detox mask, and hot towel treatment.',
        durationMin: 75,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 95,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1621607512214-68297480165e?auto=format&fit=crop&w=800&q=80',
      },
    ],
    staff: [
      {
        name: 'Mateo Rossi',
        roleTitle: 'Master Barber & Founder',
        bio: 'Milan-trained master barber with 14 years of scissor-over-comb and straight-razor mastery.',
        avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
      },
      {
        name: 'Devon Brooks',
        roleTitle: 'Senior Fade & Texture Specialist',
        bio: 'Renowned for surgical-grade skin fades, crop textures, and sharp beard lineups.',
        avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },

  HAIR_BEAUTY_SALON: {
    key: 'HAIR_BEAUTY_SALON',
    label: 'Hair & Beauty Salon',
    tagline: 'Couture Balayage, Glossing & Editorial Hair Design',
    description:
      'High-fashion color correction, hand-painted dimensional balayage, and bond-building hair rituals with dedicated processing buffers.',
    depositType: 'PERCENTAGE',
    depositValue: 25,
    cancellationWindowHrs: 24,
    cancellationPolicy:
      'A 25% booking deposit secures your stylist and color chemistry allocation. Rescheduling is complimentary up to 24 hours prior.',
    themeConfig: {
      primaryColor: '#ec4899',
      accentColor: '#a855f7',
      surfaceStyle: 'rose-velvet',
      fontHeading: 'Playfair Display',
      heroBadge: 'Editorial Hair & Color Atelier',
    },
    categories: [
      { name: 'Dimensional Color & Balayage', description: 'Bespoke hand-painted color and glossing', sortOrder: 1 },
      { name: 'Couture Cut & Blowout', description: 'Runway-inspired cuts and silk press styling', sortOrder: 2 },
      { name: 'Bond & Keratin Treatments', description: 'Molecular repair and frizz-smoothing rituals', sortOrder: 3 },
    ],
    services: [
      {
        categoryName: 'Dimensional Color & Balayage',
        name: 'Lived-In French Balayage + Olaplex Gloss',
        description: 'Full custom hand-painted balayage, root melt, bond-multiplier protection, and signature waves.',
        durationMin: 150,
        bufferBeforeMin: 10,
        bufferAfterMin: 20,
        price: 280,
        requiresIntake: true,
        intakePrompt: 'Please list any box dye, henna, or keratin treatments applied to your hair in the last 12 months.',
        requiresArtUpload: true,
        imageUrl: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Couture Cut & Blowout',
        name: 'Director Cut & Glass-Hair Blowout',
        description: 'Face-framing architectural cut, scalp massage, and humidity-proof mirror shine blowout.',
        durationMin: 60,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 110,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Bond & Keratin Treatments',
        name: 'Caviar & K18 Molecular Hair Revival',
        description: 'Deep peptide reconstruction for bleached or heat-stressed hair with infrared steam infusion.',
        durationMin: 75,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 145,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1519699047748-de8e457a634e?auto=format&fit=crop&w=800&q=80',
      },
    ],
    staff: [
      {
        name: 'Camille Laurent',
        roleTitle: 'Creative Color Director',
        bio: 'Parisian colorist specializing in sun-kissed blonde alchemy and seamless brunette dimension.',
        avatarUrl: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80',
      },
      {
        name: 'Elena Vance',
        roleTitle: 'Senior Cutting & Styling Specialist',
        bio: 'Editorial stylist behind London & NY Fashion Week runway looks.',
        avatarUrl: 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },

  SPA_WELLNESS: {
    key: 'SPA_WELLNESS',
    label: 'Day Spa & Wellness Center',
    tagline: 'Holistic Bodywork, Hydrotherapy & Clinical Botanicals',
    description:
      'Sanctuary of restorative deep-tissue therapy, lymphatic sculpting facials, and infrared sauna suites with private suite turnaround buffers.',
    depositType: 'PERCENTAGE',
    depositValue: 50,
    cancellationWindowHrs: 24,
    cancellationPolicy:
      'A 50% suite reservation deposit is required at booking to reserve your private treatment room and therapist.',
    themeConfig: {
      primaryColor: '#10b981',
      accentColor: '#14b8a6',
      surfaceStyle: 'emerald-zen',
      fontHeading: 'Playfair Display',
      heroBadge: 'Luxury Holistic Spa & Sanctuary',
    },
    categories: [
      { name: 'Therapeutic Bodywork & Massage', description: 'Myofascial release, hot basalt stone, and neuromuscular therapy', sortOrder: 1 },
      { name: 'Sculpting & Oxygen Facials', description: 'Buccal massage, cryo-lymphatic drainage, and LED cellular renewal', sortOrder: 2 },
      { name: 'Contrast & Infrared Rituals', description: 'Private cedar infrared sauna and cold plunge suites', sortOrder: 3 },
    ],
    services: [
      {
        categoryName: 'Therapeutic Bodywork & Massage',
        name: '90-Min Volcanic Basalt & Deep Tissue Ritual',
        description: 'Full-body myofascial trigger point release paired with warm volcanic basalt stones and wild vetiver oil.',
        durationMin: 90,
        bufferBeforeMin: 10,
        bufferAfterMin: 15,
        price: 190,
        requiresIntake: true,
        intakePrompt: 'Indicate areas of tension, pressure preference (Light/Medium/Firm), pregnancy status, or recent injuries.',
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1544161515-4ab6ce6db874?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Sculpting & Oxygen Facials',
        name: 'Buccal Sculpt & Cryo-Peptide Glass Facial',
        description: 'Intra-oral jawline sculpting, microcurrent lift, hyperbaric oxygen infusion, and Dermalux LED therapy.',
        durationMin: 75,
        bufferBeforeMin: 10,
        bufferAfterMin: 15,
        price: 220,
        requiresIntake: true,
        intakePrompt: 'Note any retinoid use in the past 7 days, active skin conditions, or recent injectables.',
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Contrast & Infrared Rituals',
        name: 'Private Contrast Suite (Infrared Sauna + Plunge)',
        description: '60-minute private suite featuring full-spectrum infrared chromotherapy and 39°F ozone cold plunge.',
        durationMin: 60,
        bufferBeforeMin: 5,
        bufferAfterMin: 15,
        price: 95,
        requiresIntake: true,
        intakePrompt: 'Confirm no cardiovascular contraindications to high heat or cold immersion.',
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?auto=format&fit=crop&w=800&q=80',
      },
    ],
    staff: [
      {
        name: 'Freya Lindqvist',
        roleTitle: 'Lead Holistic Esthetician',
        bio: 'Stockholm-trained facialist specializing in buccal lymphatic sculpting and barrier restoration.',
        avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80',
      },
      {
        name: 'Liam O’Connor',
        roleTitle: 'Senior Neuromuscular Therapist',
        bio: 'Sports recovery and deep myofascial specialist working with marathoners and executives.',
        avatarUrl: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },

  NAIL_AESTHETICS: {
    key: 'NAIL_AESTHETICS',
    label: 'Nail Lounge & Aesthetics Clinic',
    tagline: 'Russian BIAB Manicures, Nail Couture & Medical Aesthetics',
    description:
      'Ultra-clean e-file cuticle work, Japanese builder gel extensions, and doctor-led injectables & skin boosters under strict 24-hour policy.',
    depositType: 'PERCENTAGE',
    depositValue: 30,
    cancellationWindowHrs: 24,
    cancellationPolicy:
      'Strict 24-Hour Cancellation Policy: Deposits are forfeited for cancellations or reschedules made less than 24 hours before your appointment.',
    themeConfig: {
      primaryColor: '#06b6d4',
      accentColor: '#8b5cf6',
      surfaceStyle: 'clinical-pearl',
      fontHeading: 'Playfair Display',
      heroBadge: 'Luxury Nail Architecture & Medical Aesthetics',
    },
    categories: [
      { name: 'BIAB & Japanese Gel Nails', description: 'Structured builder gel and bespoke nail art', sortOrder: 1 },
      { name: 'Injectable Aesthetics & Consultations', description: 'Anti-wrinkle, lip harmonization, and polynucleotides', sortOrder: 2 },
      { name: 'Medical Pedicures', description: 'Waterless podiatry-grade foot restoration', sortOrder: 3 },
    ],
    services: [
      {
        categoryName: 'BIAB & Japanese Gel Nails',
        name: 'Russian Cuticle Manicure + BIAB Chrome Set',
        description: 'Precision diamond-bit cuticle work, structured Builder In A Bottle apex overlay, and glazed chrome or custom art.',
        durationMin: 90,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 115,
        requiresIntake: true,
        intakePrompt: 'Do you currently have gel/acrylic on your nails requiring soak-off? Upload inspiration art if desired.',
        requiresArtUpload: true,
        imageUrl: 'https://images.unsplash.com/photo-1604654894610-df63bc536371?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Injectable Aesthetics & Consultations',
        name: 'Facial Harmonization & Aesthetics Consultation',
        description: '3D facial assessment with Dr. Clara Chen for subtle lip hydration, masseter relief, or skin boosters.',
        durationMin: 45,
        bufferBeforeMin: 10,
        bufferAfterMin: 10,
        price: 150,
        requiresIntake: true,
        intakePrompt: 'Mandatory: List any allergies, autoimmune conditions, pregnancy/nursing status, or prior dermal fillers.',
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1616394584738-fc6e612e71b9?auto=format&fit=crop&w=800&q=80',
      },
      {
        categoryName: 'Medical Pedicures',
        name: 'Waterless Medi-Pedi & Paraffin Seal',
        description: 'Hygienic dry e-file callus elimination, keratin nail strengthening, and warm collagen bootie wrap.',
        durationMin: 60,
        bufferBeforeMin: 5,
        bufferAfterMin: 10,
        price: 85,
        requiresIntake: false,
        requiresArtUpload: false,
        imageUrl: 'https://images.unsplash.com/photo-1519014816548-bf5fe059798b?auto=format&fit=crop&w=800&q=80',
      },
    ],
    staff: [
      {
        name: 'Dr. Clara Chen, MBBS',
        roleTitle: 'Medical Director & Aesthetic Physician',
        bio: 'Board-certified aesthetic clinician focused on natural anatomical harmonization and regenerative skin boosters.',
        avatarUrl: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=400&q=80',
      },
      {
        name: 'Yuki Sato',
        roleTitle: 'Master Nail Architect',
        bio: 'Japanese gel artist celebrated for micro-handpainted nail art and flawless Russian BIAB structure.',
        avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80',
      },
    ],
  },
};

export const DEFAULT_WORKING_HOURS = {
  monday: { isOpen: true, start: '09:00', end: '19:00' },
  tuesday: { isOpen: true, start: '09:00', end: '19:00' },
  wednesday: { isOpen: true, start: '09:00', end: '19:00' },
  thursday: { isOpen: true, start: '09:00', end: '20:00' },
  friday: { isOpen: true, start: '09:00', end: '20:00' },
  saturday: { isOpen: true, start: '10:00', end: '18:00' },
  sunday: { isOpen: false, start: '10:00', end: '16:00' },
};

export const DEFAULT_BREAK_TIMES = [
  { start: '13:00', end: '13:45', label: 'Lunch & Sanitization Break' },
];
