export type Member = { name: string; file: string; ig: string };
export type Slide = { src: string; caption: string };
export type GalleryItem = {
  id: string;
  src: string;
  caption: string;
  remote?: boolean;
  albumId?: string | null;
};

export const members: Member[] = [
  { name: 'Gemma', file: 'Gemma.jpg', ig: '@gemma_trianita' },
  { name: 'Rahel', file: 'Rahel.jpg', ig: '@d.rahell' },
  { name: 'Eci', file: 'Ecii.jpg', ig: '@aryameic_' },
  { name: 'Axel', file: 'Axel.jpg', ig: '@kannaxel' },
  { name: 'Diana', file: 'Diana.jpg', ig: '@diana.hyvn' },
  { name: 'Gisa', file: 'Gisa.jpg', ig: '@agsttca' },
  { name: 'Apay', file: 'Apay.jpg', ig: '@rzfa.jpg' },
  { name: 'Diza', file: 'Diza.jpg', ig: '@diza_.agny10' },
  { name: 'Ray', file: 'Ray.jpg', ig: '@ray.w.w' },
  { name: 'Halena', file: 'Halena.jpg', ig: '@halenamorr' },
  { name: 'Aufa', file: 'Aufa.jpg', ig: '@_aupaaaaaaa' },
  { name: 'Naycila', file: 'Naycila.jpg', ig: '@nycyvna' },
  { name: 'Rafif', file: 'Rafif.jpg', ig: '@rappymn' },
  { name: 'Angel', file: 'Angel.jpg', ig: '@anthrangel_' },
  { name: 'Vemila', file: 'Vemila.jpg', ig: '@vemilaai_' },
  { name: 'Bunga', file: 'Bunga.jpg', ig: '@bungaseptyaa' },
  { name: 'Fian', file: 'Fian.jpg', ig: '@fiandraarazak' },
  { name: 'Efrhon', file: 'Efrhon.jpg', ig: '@bukan_erpon' },
  { name: 'Nicho', file: 'Nicho.jpg', ig: '@nicholasms_' },
  { name: 'Fey', file: 'Fey.jpg', ig: '@rifayyasafaa' },
];

export const highlights: Slide[] = [
  { src: '/GALER/FOTOSUD.JPG', caption: 'hummm' },
  { src: '/GALER/KIDZANIA.jpeg', caption: 'Kidzania Asik' },
  { src: '/GALER/JP1.jpeg', caption: 'Lesttt gooo Jatim Park 1' },
  { src: '/GALER/FOTOBOTH.jpeg', caption: 'Lop u oll' },
  { src: '/GALER/PIM.jpg', caption: 'Muaythai Lomba' },
];

const m = (file: string, caption: string, i: number): GalleryItem => ({
  id: `static-${i}`,
  src: `/MOMENT/${file}`,
  caption,
});

export const staticGallery: GalleryItem[] = [
  m('Kidzania1.jpg', 'Kidzania', 1),
  m('UltahApay.jpg', 'NgopBar', 2),
  m('Kidzaniaa.jpg', 'Theater', 3),
  m('JP1kantin.jpg', 'Mangan', 4),
  m('JP1parkiran.jpg', 'Muaythai Josjis', 5),
  m('JP1travel.jpg', 'bye bye JP1', 6),
  m('RE.jpg', 'RE 1 cuy', 7),
  m('Batikday.jpg', 'Batik Day', 8),
  m('Kidzania2.jpg', 'Nooo Kidzania', 9),
  m('KidzaniaTheatre.jpg', 'Theater', 10),
  m('KidzaniaEntry.jpeg', 'Kidzania tercinta', 11),
  m('Ngopii.JPG', 'Ngopss', 12),
  m('Spiderman.jpg', "Who's Peter?", 13),
  m('Odyssey.jpg', 'Odysseussss', 14),
];

export const agenda = [
  { day: 'Jumat', time: '19:30 - Selesai', title: 'Tumbuh Berkembang Bersama', place: 'Warung Kopi Basecamp' },
  { day: 'Sabtu', time: '20:00 - Selesai', title: 'Kumpul Rutin & Sharing Session', place: 'Balai Gunungsari' },
  { day: 'Minggu', time: '07:30 - 23:00', title: 'Tumbuh Berkembang Bersama', place: 'Anywhere' },
];
