import {
  BadgeDollarSign,
  Bell,
  BellRing,
  BookOpen,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  CirclePlay,
  Clapperboard,
  ClipboardCheck,
  ContactRound,
  Copy,
  CreditCard,
  Eye,
  FilePenLine,
  FileText,
  Film,
  Focus,
  GraduationCap,
  House,
  IdCard,
  ImagePlus,
  Inbox,
  Layers,
  LayoutGrid,
  Lightbulb,
  Lock,
  Mic,
  PenLine,
  Plus,
  ReceiptText,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Tag,
  Ticket,
  Upload,
  UserCheck,
  UserRound,
  Users,
  Video,
  X,
} from "lucide"
import {
  MorphIcon,
  type IconInput,
  type MorphIconProps,
  type MorphOptions,
} from "morphicons/react"
import { cn } from "cn"

import type { Status } from "./demo"
import type { VideoProjectStatus } from "./v6-types"

export type MorphIconPair = {
  idle: IconInput
  active: IconInput
}

/** Expressive spring tuned so 16px geometric morph trajectories read clearly. */
export const navMorphSpring: MorphOptions = { stiffness: 210, damping: 18 }
export const statusMorphSpring: MorphOptions = { stiffness: 190, damping: 20 }

export const clientNavMorphIcons: Record<
  "overview" | "planner" | "academy" | "hub" | "billing" | "profile",
  MorphIconPair
> = {
  overview: { idle: House, active: LayoutGrid },
  planner: { idle: Lightbulb, active: ClipboardCheck },
  academy: { idle: BookOpen, active: GraduationCap },
  hub: { idle: Film, active: Clapperboard },
  billing: { idle: CreditCard, active: ReceiptText },
  profile: { idle: UserRound, active: IdCard },
}

export const teamNavMorphIcons: Record<
  "orders" | "production" | "pricing" | "quote" | "clients" | "permissions" | "previews" | "ai-models",
  MorphIconPair
> = {
  orders: { idle: Inbox, active: ClipboardCheck },
  production: { idle: Film, active: Clapperboard },
  pricing: { idle: Tag, active: BadgeDollarSign },
  quote: { idle: FileText, active: Send },
  clients: { idle: Users, active: ContactRound },
  permissions: { idle: Lock, active: ShieldCheck },
  previews: { idle: Video, active: CirclePlay },
  "ai-models": { idle: SlidersHorizontal, active: Layers },
}

export const notificationBellMorphIcons = {
  read: Bell as IconInput,
  unread: BellRing as IconInput,
  open: X as IconInput,
}

export const orderStatusMorphIcons: Record<Status, IconInput> = {
  waiting_assets: Upload,
  producing: Clapperboard,
  waiting_confirm: Eye,
  revision: PenLine,
  approved: Check,
  completed: CircleCheck,
}

export const checkoutPlanMorphIcons: Record<
  "presenter" | "cinematic" | "other" | "trial",
  MorphIconPair
> = {
  presenter: { idle: Video, active: CirclePlay },
  cinematic: { idle: Film, active: Clapperboard },
  other: { idle: Layers, active: SlidersHorizontal },
  trial: { idle: Camera, active: Focus },
}

export const v6ProjectStatusMorphIcons: Record<VideoProjectStatus, IconInput> = {
  draft: FilePenLine,
  payment_required: CreditCard,
  submitted: Send,
  action_required_info: CircleAlert,
  preparing_avatar: Camera,
  awaiting_identity: Eye,
  awaiting_script: FileText,
  in_production: Clapperboard,
  pending_approval: ShieldCheck,
  ready_to_download: CircleCheck,
  revision_in_progress: PenLine,
  cancelled: X,
}

export const v6BalancePoolMorphIcons: Record<
  "presenter" | "cinematic" | "trial",
  MorphIconPair
> = {
  presenter: { idle: Video, active: CirclePlay },
  cinematic: { idle: Film, active: Clapperboard },
  trial: { idle: Ticket, active: Focus },
}

export const v6AvatarReadyMorphIcons: MorphIconPair = {
  idle: Clapperboard,
  active: UserCheck,
}

export const v6PhotoSlotMorphIcons: MorphIconPair = {
  idle: ImagePlus,
  active: CircleCheck,
}

export const v6VoiceRecordMorphIcons: MorphIconPair = {
  idle: Mic,
  active: Square,
}

export const v6VideoRecordMorphIcons: MorphIconPair = {
  idle: Video,
  active: Square,
}

export const v6ContentModeMorphIcons: Record<
  "own_script" | "help_write" | "find_topic",
  MorphIconPair
> = {
  own_script: { idle: PenLine, active: FilePenLine },
  help_write: { idle: FileText, active: ClipboardCheck },
  find_topic: { idle: Lightbulb, active: Layers },
}

export const v6CopyMorphIcons: MorphIconPair = {
  idle: Copy,
  active: Check,
}

export const v6ExpandMorphIcons: MorphIconPair = {
  idle: ChevronDown,
  active: ChevronUp,
}

export const v6CheckToggleMorphIcons: MorphIconPair = {
  idle: Plus,
  active: Check,
}

export function AppMorphIcon({
  className,
  spring = navMorphSpring,
  reducedMotion = "user",
  size = 16,
  strokeWidth = 2,
  ...props
}: MorphIconProps) {
  return (
    <MorphIcon
      spring={spring}
      reducedMotion={reducedMotion}
      size={size}
      strokeWidth={strokeWidth}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}
