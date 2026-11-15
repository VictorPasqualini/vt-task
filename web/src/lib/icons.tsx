import {
  BookOpen, Brain, Briefcase, Camera, CodeXml, Dumbbell, Footprints, Globe, GraduationCap, Guitar, Heart,
  Languages, Leaf, Mic, Moon, Mountain, Music, Palette, PenLine, Salad, Sprout, Star, Target, Wallet,
  type LucideIcon,
} from 'lucide-react';

export const AREA_ICONS: Record<string, LucideIcon> = {
  dumbbell: Dumbbell,
  languages: Languages,
  book: BookOpen,
  code: CodeXml,
  wallet: Wallet,
  heart: Heart,
  brain: Brain,
  music: Music,
  run: Footprints,
  leaf: Leaf,
  briefcase: Briefcase,
  pen: PenLine,
  globe: Globe,
  moon: Moon,
  study: GraduationCap,
  mic: Mic,
  salad: Salad,
  guitar: Guitar,
  camera: Camera,
  palette: Palette,
  mountain: Mountain,
  sprout: Sprout,
  star: Star,
  target: Target,
};

export function AreaIcon({ name, size = 16, strokeWidth = 1.9 }: { name: string; size?: number; strokeWidth?: number }) {
  const Icon = AREA_ICONS[name] ?? Target;
  return <Icon size={size} strokeWidth={strokeWidth} />;
}

export const PRESETS = [
  { name: 'Academia', icon: 'dumbbell' },
  { name: 'Inglês', icon: 'languages' },
  { name: 'Leitura', icon: 'book' },
  { name: 'Programação', icon: 'code' },
  { name: 'Finanças', icon: 'wallet' },
  { name: 'Corrida', icon: 'run' },
  { name: 'Saúde', icon: 'heart' },
  { name: 'Meditação', icon: 'brain' },
  { name: 'Música', icon: 'music' },
  { name: 'Estudos', icon: 'study' },
  { name: 'Escrita', icon: 'pen' },
  { name: 'Trabalho', icon: 'briefcase' },
];
