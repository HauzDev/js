import { BitField } from "./BitField"

/** URL base padrão da API. */
export const DEFAULT_API_URL = "https://hauz.dev/api/v1"

/** Limites documentados da plataforma. */
export const Limits = {
  /** Tamanho máximo do título de uma postagem. */
  PostTitle: 300,
  /** Máximo de caracteres de texto numa postagem. */
  PostText: 5000,
  /** Mínimo/máximo de opções de uma enquete. */
  PollOptions: { min: 2, max: 10 },
  /** Duração da enquete em minutos. */
  PollDuration: { min: 1, max: 50400 },
  /** IDs por chamada de `markManySeen`. */
  SeenBatch: 100,
  /** Itens por página. */
  PageSize: { default: 20, max: 50 },
  /** Tamanho máximo da busca. */
  Search: { min: 1, max: 100 },
  /** Eventos. */
  EventTitle: 200,
  EventContent: 2000,
  EventLocation: 200,
  EventMaxDaysAhead: 365,
  /** Perfil. */
  ProfileName: 50,
  ProfileBio: 160,
  ProfilePronouns: 30,
  Username: { min: 3, max: 21 },
  /** Descrição de comunidade, em bytes. */
  CommunityDescriptionBytes: 700,
  /** Motivo de moderação. */
  ModerationReason: 500,
  /** Duração de mute em minutos. */
  MuteMinutes: { min: 1, max: 525600 },
  /** Denúncia. */
  ReportDetails: 1000,
  /** Reconhecimentos e comentários. */
  Acknowledgment: { min: 1, max: 500 },
  /** Apps por comunidade e comunidades por app. */
  AppsPerCommunity: 20,
  CommunitiesPerApp: 40,
  CommunitiesPerVerifiedApp: 130,
  /** Gateway. */
  GatewayCommunitiesPerSocket: 130,
  GatewayMessageBytes: 1024,
  GatewayMaxSessions: 150,
} as const

/** Tipos de postagem. */
export const PostType = { Post: "POST", Repost: "REPOST", Quote: "QUOTE", Event: "EVENT", Github: "GITHUB" } as const
export type PostType = (typeof PostType)[keyof typeof PostType]

/** Tipos de fragmento (partes de uma postagem). */
export const FragmentType = { Text: "TEXT", Poll: "POLL", Event: "EVENT" } as const
export type FragmentType = (typeof FragmentType)[keyof typeof FragmentType]

/** Visibilidade de comunidade. */
export const CommunityVisibility = { Public: "PUBLIC", Authed: "AUTHED", Private: "PRIVATE" } as const
export type CommunityVisibility = (typeof CommunityVisibility)[keyof typeof CommunityVisibility]

/** Tipo de canal. */
export const ChannelType = { Forum: 1, Category: 2, Link: 3 } as const
export type ChannelType = (typeof ChannelType)[keyof typeof ChannelType]

/** Selos de verificação de um perfil. */
export const Verification = {
  User: "USER",
  Organization: "ORGANIZATION",
  PlatformOfficial: "PLATFORM_OFFICIAL",
  ImportantTech: "IMPORTANT_TECH",
  Government: "GOVERNMENT",
  AppVerified: "APP_VERIFIED",
} as const
export type Verification = (typeof Verification)[keyof typeof Verification]

/** Tipo de voto. */
export const VoteType = { Upvote: "UPVOTE", Downvote: "DOWNVOTE" } as const
export type VoteType = (typeof VoteType)[keyof typeof VoteType]

/** Motivos de denúncia. */
export const ReportReason = {
  Spam: "SPAM",
  Harassment: "HARASSMENT",
  Hate: "HATE",
  Sexual: "SEXUAL",
  Violence: "VIOLENCE",
  Illegal: "ILLEGAL",
  Impersonation: "IMPERSONATION",
  Other: "OTHER",
} as const
export type ReportReason = (typeof ReportReason)[keyof typeof ReportReason]

/** Estado de uma denúncia na fila da comunidade. */
export const ReportStatus = { Open: "OPEN", Resolved: "RESOLVED", Dismissed: "DISMISSED" } as const
export type ReportStatus = (typeof ReportStatus)[keyof typeof ReportStatus]

/** Status de presença. */
export const PresenceStatus = { Available: "available", Dnd: "dnd", Afk: "afk", Offline: "offline" } as const
export type PresenceStatus = (typeof PresenceStatus)[keyof typeof PresenceStatus]

/** Abas do feed. Vazio = "Para você". */
export const FeedTab = {
  ForYou: "",
  Following: "following",
  Friends: "friends",
  Communities: "communities",
  Profile: "profile",
} as const
export type FeedTab = (typeof FeedTab)[keyof typeof FeedTab]

/** Quem pode comentar no perfil. */
export const CommentsFrom = {
  Everyone: "EVERYONE",
  Followers: "FOLLOWERS",
  Friends: "FRIENDS",
  BestFriends: "BEST_FRIENDS",
  Nobody: "NOBODY",
} as const
export type CommentsFrom = (typeof CommentsFrom)[keyof typeof CommentsFrom]

/** Quem pode enviar reconhecimentos / comentar neles. */
export const AcknowledgmentsFrom = { Friends: "FRIENDS", BestFriends: "BEST_FRIENDS", Nobody: "NOBODY" } as const
export type AcknowledgmentsFrom = (typeof AcknowledgmentsFrom)[keyof typeof AcknowledgmentsFrom]

/** Alvo de silenciamento no feed. */
export const FeedMuteKind = { Community: "COMMUNITY", Channel: "CHANNEL", Profile: "PROFILE" } as const
export type FeedMuteKind = (typeof FeedMuteKind)[keyof typeof FeedMuteKind]

/** Idiomas suportados. */
export type Language = "pt" | "en" | "es" | "fr"

/** Tipos de notificação. */
export const NotificationType = {
  Follow: "FOLLOW",
  OrganizationInvite: "ORGANIZATION_INVITE",
  FollowRequest: "FOLLOW_REQUEST",
  Acknowledgment: "ACKNOWLEDGMENT",
  EventReminder: "EVENT_REMINDER",
  EventStarted: "EVENT_STARTED",
  EventUpdated: "EVENT_UPDATED",
  InviteReceived: "INVITE_RECEIVED",
  Comment: "COMMENT",
  Mention: "MENTION",
  Like: "LIKE",
  Repost: "REPOST",
  Quote: "QUOTE",
  PollVote: "POLL_VOTE",
  FollowAccepted: "FOLLOW_ACCEPTED",
  BestFriend: "BEST_FRIEND",
  AcknowledgmentApproved: "ACKNOWLEDGMENT_APPROVED",
  AcknowledgmentComment: "ACKNOWLEDGMENT_COMMENT",
  EventAttendee: "EVENT_ATTENDEE",
  OrganizationMember: "ORGANIZATION_MEMBER",
  OrganizationMembership: "ORGANIZATION_MEMBERSHIP",
  CommunityMember: "COMMUNITY_MEMBER",
  CommunityRequest: "COMMUNITY_REQUEST",
  CommunityRole: "COMMUNITY_ROLE",
  CommunityModeration: "COMMUNITY_MODERATION",
  PollEnded: "POLL_ENDED",
  InviteUsed: "INVITE_USED",
  Moderation: "MODERATION",
} as const
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType]

/**
 * Flags do gateway para `subscribe_notifications` (`1 << n`, na ordem da documentação).
 * Some as que quiser, ou use {@link NotificationFlagsBitField}.
 */
export const NotificationFlags = {
  Follow: 1 << 0,
  OrganizationInvite: 1 << 1,
  FollowRequest: 1 << 2,
  Acknowledgment: 1 << 3,
  EventReminder: 1 << 4,
  EventStarted: 1 << 5,
  EventUpdated: 1 << 6,
  InviteReceived: 1 << 7,
  Comment: 1 << 8,
  Mention: 1 << 9,
  Like: 1 << 10,
  Repost: 1 << 11,
  Quote: 1 << 12,
  PollVote: 1 << 13,
  FollowAccepted: 1 << 14,
  BestFriend: 1 << 15,
  AcknowledgmentApproved: 1 << 16,
  AcknowledgmentComment: 1 << 17,
  EventAttendee: 1 << 18,
  OrganizationMember: 1 << 19,
  OrganizationMembership: 1 << 20,
  CommunityMember: 1 << 21,
  CommunityRequest: 1 << 22,
  CommunityRole: 1 << 23,
  CommunityModeration: 1 << 24,
  PollEnded: 1 << 25,
  InviteUsed: 1 << 26,
  Moderation: 1 << 27,
} as const
export type NotificationFlagName = keyof typeof NotificationFlags

/** Máscara de {@link NotificationFlags}. */
export class NotificationFlagsBitField extends BitField<typeof NotificationFlags> {
  static readonly Flags = NotificationFlags
  /** Todas as notificações. */
  static readonly All = Object.values(NotificationFlags).reduce<number>((a, b) => a | b, 0)
  constructor(bits: number | NotificationFlagName | Array<number | NotificationFlagName> | NotificationFlagsBitField = 0) {
    super(NotificationFlags, bits)
  }
}

/** Flags de eventos de comunidade do gateway. */
export const CommunityEventFlags = {
  /** Postagem nova (inclui citações, reposts e eventos). */
  PostCreated: 1 << 0,
  /** Comentário novo em qualquer postagem da comunidade. */
  CommentCreated: 1 << 1,
} as const
export type CommunityEventFlagName = keyof typeof CommunityEventFlags

/** Máscara de {@link CommunityEventFlags}. */
export class CommunityEventsBitField extends BitField<typeof CommunityEventFlags> {
  static readonly Flags = CommunityEventFlags
  /** `PostCreated | CommentCreated` (valor 3). */
  static readonly All = 3
  constructor(bits: number | CommunityEventFlagName | Array<number | CommunityEventFlagName> | CommunityEventsBitField = 0) {
    super(CommunityEventFlags, bits)
  }
}

/** Permissões de comunidade. */
export const PermissionFlags = {
  Admin: 1 << 0,
  Post: 1 << 1,
  Comment: 1 << 2,
  ViewPosts: 1 << 3,
  DeleteOthersPosts: 1 << 4,
  Pin: 1 << 5,
  ManageCommunity: 1 << 6,
  ManageRoles: 1 << 7,
  ViewChannels: 1 << 8,
  ManageChannels: 1 << 9,
  ViewAuditLog: 1 << 10,
  ManageMembers: 1 << 11,
  ManageEvents: 1 << 12,
  RepostFromOtherCommunities: 1 << 13,
  ManageApps: 1 << 14,
} as const
export type PermissionFlagName = keyof typeof PermissionFlags

/**
 * Máscara de permissões de comunidade. `Admin` não implica as demais no
 * `has()` — use {@link PermissionsBitField.hasWithAdmin} para tratar Admin como "tudo".
 */
export class PermissionsBitField extends BitField<typeof PermissionFlags> {
  static readonly Flags = PermissionFlags
  static readonly All = Object.values(PermissionFlags).reduce<number>((a, b) => a | b, 0)
  constructor(bits: number | PermissionFlagName | Array<number | PermissionFlagName> | PermissionsBitField = 0) {
    super(PermissionFlags, bits)
  }
  /** Como `has`, mas `true` sempre que o Admin estiver ligado. */
  hasWithAdmin(bit: number | PermissionFlagName | Array<number | PermissionFlagName>): boolean {
    return this.has("Admin") || this.has(bit)
  }
}

/** Posições reservadas de cargos. Menor número = mais alto. */
export const RolePosition = { Owner: 0, App: 253, Member: 254, Guest: 255 } as const

/** Códigos gerais de erro da API (`code`). */
export const ErrorCodes = {
  /** Precisa de login (token ausente, inválido ou invalidado). */
  Unauthenticated: 1,
  /** Ratelimit (vem com `end_at`). */
  RateLimited: 4,
  /** Argumentos faltando ou inválidos. */
  InvalidArguments: 5,
  /** Erro inesperado no servidor. */
  ServerError: 6,
  /** Precisa ter um perfil. */
  ProfileRequired: 7,
  /** Organização inválida ou sem acesso. */
  InvalidOrganization: 8,
  /** Comunidade inválida, inexistente ou sem acesso. */
  InvalidCommunity: 9,
  /** Bloqueado pela automoderação. */
  AutoModerated: 10,
  /** Postagem não existe ou você não pode vê-la. */
  PostNotFound: 11,
  /** Sem permissão da plataforma / rota bloqueada para apps (HTTP 403). */
  PlatformForbidden: 12,
  /** Sem permissão da comunidade. */
  CommunityForbidden: 14,
  /** Conta suspensa ou banida. */
  AccountSuspended: 15,
  /** Organização ou comunidade suspensa. */
  CommunitySuspended: 18,
  /** O autor da postagem bloqueou você. */
  BlockedByAuthor: 20,
  /** Limite atingido (apps por comunidade, comunidades por app...). */
  LimitReached: 21,
  /** App inexistente ou privado sem autorização (rotas de instalação). */
  AppNotFound: 23,
} as const
export type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes]

/** Descrição humana dos códigos gerais. */
export const ErrorCodeMessages: Record<number, string> = {
  1: "Precisa de login: token ausente, inválido ou invalidado.",
  4: "Ratelimit atingido.",
  5: "Argumentos faltando ou inválidos.",
  6: "Erro inesperado no servidor.",
  7: "É preciso ter um perfil.",
  8: "Organização inválida ou sem acesso.",
  9: "Comunidade inválida, inexistente ou sem acesso.",
  10: "Bloqueado pela automoderação.",
  11: "A postagem não existe ou o app não pode vê-la.",
  12: "Sem permissão da plataforma (rota bloqueada para apps).",
  14: "Sem permissão da comunidade.",
  15: "Conta suspensa ou banida.",
  18: "Organização ou comunidade suspensa.",
  20: "O autor da postagem bloqueou o app.",
  21: "Limite atingido (apps por comunidade, comunidades por app...).",
  23: "App inexistente ou privado sem autorização.",
}

/** Códigos de erro enviados pelo gateway (mensagens `error`). */
export const GatewayErrorCodes = {
  /** Mensagem, tipo ou flags inválidos (só valem 1, 2 e 3 nas comunidades). */
  InvalidMessage: 1,
  /** Comunidade não existe. */
  CommunityNotFound: 2,
  /** O app não está instalado na comunidade. */
  NotInstalled: 3,
  /** Comunidades demais neste socket, ou conexões demais. */
  TooMany: 4,
} as const
export type GatewayErrorCode = (typeof GatewayErrorCodes)[keyof typeof GatewayErrorCodes]

/** Códigos de fechamento do gateway. */
export const GatewayCloseCodes = {
  /** Token resetado, invalidado ou organização suspensa. NÃO reconecte com o mesmo token. */
  TokenInvalidated: 4001,
  /** Passou de 150 sessões simultâneas: token invalidado e organização notificada. */
  TooManySessions: 4002,
  /** Conexões demais ou reinício: reconecte depois de um tempo. */
  TryAgainLater: 1013,
} as const
