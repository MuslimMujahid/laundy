import { ShopScope, ShopSettings, StaffMember } from '../entities';
import type { IShopTransaction } from './shop-transaction.interface';

/** The owner who makes a change, or null for a command of the operator. */
export type StaffChangeAuthor = {
  membershipId: string;
  sessionId: string;
} | null;

/** Null for a command, which nobody sends twice by accident. */
export type StaffAction = { actionId: string; fingerprint: string } | null;

export type AddStaffMemberData = Pick<
  StaffMember,
  'name' | 'email' | 'roles'
> & {
  author: StaffChangeAuthor;
  action: StaffAction;
};

export type SaveStaffAccessData = Pick<StaffMember, 'roles' | 'active'> & {
  author: StaffChangeAuthor;
  action: StaffAction;
};

export type CreatePasswordLinkData = {
  author: StaffChangeAuthor;
  expiresAt: Date;
};

/** Signs the person out, except from the session of the author. */
export type ResetSecondFactorData = {
  author: StaffChangeAuthor;
  action: StaffAction;
};

export type CreateShopData = ShopSettings & { providerName: string };

export interface IStaffTransaction extends IShopTransaction {
  findStaffMember(
    scope: ShopScope,
    membershipId: string,
  ): Promise<StaffMember | null>;

  /** The content that this action ID was used with, and for whom. */
  findStaffAction(
    scope: ShopScope,
    actionId: string,
  ): Promise<{ fingerprint: string; membershipId: string } | null>;

  /** Whether anyone at all uses it. Keeps others from taking it meanwhile. */
  isEmailInUse(email: string): Promise<boolean>;

  /** Saves the account, membership, roles and history. */
  addStaffMember(
    scope: ShopScope,
    data: AddStaffMemberData,
  ): Promise<StaffMember>;

  /**
   * Saves what someone may do from now on, and the history. Someone who isn't
   * active any more is also signed out, and can't use a password link.
   */
  saveStaffAccess(
    scope: ShopScope,
    member: StaffMember,
    data: SaveStaffAccessData,
  ): Promise<StaffMember>;

  /** Ends earlier links. Returns the token, which can't be read back. */
  createPasswordLink(
    scope: ShopScope,
    member: StaffMember,
    data: CreatePasswordLinkData,
  ): Promise<string>;

  /** Lets them sign in with only a password, and set up a second factor again. */
  resetSecondFactor(
    scope: ShopScope,
    member: StaffMember,
    data: ResetSecondFactorData,
  ): Promise<StaffMember>;

  /** Saves a new provider with one shop, which has no staff or prices yet. */
  createShop(data: CreateShopData): Promise<ShopScope>;
}

export interface IStaffRepository {
  /** Everyone who works or worked at the shop, by name. */
  findStaff(scope: ShopScope): Promise<StaffMember[]>;

  /** Where someone works. An email address belongs to one shop at most. */
  findByEmail(
    email: string,
  ): Promise<(ShopScope & Pick<StaffMember, 'membershipId'>) | null>;

  findShop(shopId: string): Promise<ShopScope | null>;

  /** Commits when `work` resolves. Saves nothing when it rejects. */
  runStaffChange<T>(
    work: (change: IStaffTransaction) => Promise<T>,
  ): Promise<T>;
}

export const STAFF_REPOSITORY = Symbol('IStaffRepository');
