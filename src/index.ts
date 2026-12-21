// Cliente
export { Client } from "./client/Client"
export type { ClientOptions, ClientEvents } from "./client/Client"

// Baixo nível
export { REST } from "./rest/REST"
export type { RESTOptions, RESTEvents, RequestOptions, HTTPMethod } from "./rest/REST"
export { Gateway } from "./gateway/Gateway"
export type { GatewayOptions, GatewayEvents, GatewayMessage } from "./gateway/Gateway"
export { ChangeSocket } from "./gateway/ChangeSocket"
export type { CommunityChangeKind, ChangeSocketEvents } from "./gateway/ChangeSocket"

// Erros
export {
  HauzError,
  HauzAPIError,
  RateLimitError,
  HTTPError,
  HauzValidationError,
  GatewayError,
  describeRouteError,
  ROUTE_ERRORS,
} from "./errors"
export type { APIErrorBody } from "./errors"

// Estruturas
export { Base } from "./structures/Base"
export { Profile } from "./structures/Profile"
export type { ProfilePostsOptions, ProfileSummary, Relationship, PairRelationship } from "./structures/Profile"
export { ClientUser } from "./structures/ClientUser"
export type { NotificationSettings, Interests } from "./structures/ClientUser"
export { Post } from "./structures/Post"
export type { Fragment, TextFragment, PollFragment, EventFragment, PollOption, PollResults } from "./structures/Post"
export { Community } from "./structures/Community"
export type { CommunityMe } from "./structures/Community"
export { Channel } from "./structures/Channel"
export type { PermissionOverride, ChannelPermissionOverrides } from "./structures/Channel"
export { Role } from "./structures/Role"
export { Member } from "./structures/Member"
export { Notification } from "./structures/Notification"
export { App } from "./structures/App"

// Gerenciadores
export { PostManager } from "./managers/PostManager"
export type { PostTarget } from "./managers/PostManager"
export { ProfileManager } from "./managers/ProfileManager"
export type { Acknowledgment } from "./managers/ProfileManager"
export { CommunityManager } from "./managers/CommunityManager"
export {
  ChannelManager,
  RoleManager,
  MemberManager,
  ModerationManager,
  RuleManager,
  CommunityAppManager,
  CommunityEventManager,
} from "./managers/CommunityManagers"
export type {
  ChannelCreateOptions,
  ChannelMoveOptions,
  PermissionOverrideOptions,
  RoleCreateOptions,
  RoleEditOptions,
  CommunityEditOptions,
  Sidebar,
  Ban,
  JoinRequest,
  CommunityReport,
  AuditLogEntry,
  RulesState,
} from "./managers/CommunityManagers"
export { FeedManager, SearchManager, EventManager, MediaManager } from "./managers/MiscManagers"
export type {
  FeedOptions,
  SearchOptions,
  AttendanceResult,
  EventEditOptions,
  UploadedImage,
  UploadedFile,
  UploadedVideo,
} from "./managers/MiscManagers"
export type { PageOptions } from "./managers/shared"

// Builders
export {
  PostBuilder,
  PollBuilder,
  EventBuilder,
  RulesBuilder,
} from "./builders"
export type { PostOptions, PostResolvable, PollData, EventData, RuleData, FragmentInput } from "./builders"

// Utilitários e constantes
export { Collection } from "./util/Collection"
export { Cache, DEFAULT_CACHE_SIZE } from "./util/Cache"
export type { CacheOptions } from "./util/Cache"
export { BitField } from "./util/BitField"
export { camelize, parseJSON, stringifyJSON, intId } from "./util/json"
export type { Snowflake, SnowflakeResolvable } from "./util/json"
export type { FileResolvable } from "./util/files"
export * from "./util/Constants"
