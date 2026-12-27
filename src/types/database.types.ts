/**
 * ServiceBondhu PostgreSQL / Supabase Database TypeScript Contract
 * Mirrors supabase/migrations/0001..0010 (21 tables, v_job_financial_summary view, and RPCs).
 * Note: Replace or regenerate via `supabase gen types typescript` once connected to a live project.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type DbUserStatus = 'active' | 'locked' | 'suspended';
export type DbOtpPurpose = 'owner_registration' | 'staff_invitation' | 'password_reset';
export type DbOrgStatus = 'active' | 'suspended' | 'deactivated';
export type DbSubscriptionStatus = 'trial' | 'active' | 'past_due' | 'expired' | 'cancelled';
export type DbOrgCreatedVia = 'self_registration' | 'super_admin';
export type DbMemberRole = 'owner' | 'manager' | 'technician';
export type DbMemberStatus = 'active' | 'suspended' | 'deactivated';
export type DbInviteStatus = 'pending' | 'accepted' | 'expired' | 'cancelled';
export type DbCustomerStatus = 'active' | 'archived';
export type DbApplianceType =
  | 'AC'
  | 'Refrigerator'
  | 'Washing Machine'
  | 'RO Purifier'
  | 'Water Filter'
  | 'IPS'
  | 'Oven'
  | 'Other';
export type DbJobPriority = 'normal' | 'urgent';
export type DbJobStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'On Hold'
  | 'Completed'
  | 'Cancelled';
export type DbJobPrevStatus = 'Pending' | 'Assigned' | 'In Progress';
export type DbJobAssignmentRole = 'primary' | 'supporting';
export type DbBillType = 'simple' | 'detailed';
export type DbCorrectionStatus = 'pending' | 'approved' | 'rejected';
export type DbPaymentMethod = 'Cash' | 'bKash' | 'Nagad' | 'Rocket' | 'Bank Transfer';
export type DbPaymentStatus = 'valid' | 'voided';
export type DbRefundTrigger = 'job_cancelled' | 'no_charge' | 'bill_correction_excess';
export type DbRefundStatus = 'pending_approval' | 'approved' | 'rejected';
export type DbSupportSessionStatus =
  | 'requested'
  | 'active'
  | 'expired'
  | 'closed_by_admin'
  | 'revoked_by_owner'
  | 'rejected';

export interface DatabaseRelationship {
  foreignKeyName: string;
  columns: string[];
  isOneToOne?: boolean;
  referencedRelation: string;
  referencedColumns: string[];
}

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          mobile_number: string;
          full_name: string;
          email: string | null;
          is_platform_super_admin: boolean;
          status: DbUserStatus;
          password_set_at: string | null;
          last_login_at: string | null;
          failed_login_attempts: number;
          locked_until: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          mobile_number: string;
          full_name: string;
          email?: string | null;
          is_platform_super_admin?: boolean;
          status?: DbUserStatus;
          password_set_at?: string | null;
          last_login_at?: string | null;
          failed_login_attempts?: number;
          locked_until?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['users']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      otp_verifications: {
        Row: {
          id: number;
          mobile_number: string;
          purpose: DbOtpPurpose;
          otp_hash: string;
          expires_at: string;
          attempts: number;
          max_attempts: number;
          user_id: string | null;
          verified_at: string | null;
          consumed_at: string | null;
          ip_address: string | null;
          created_at: string;
        };
        Insert: {
          mobile_number: string;
          purpose: DbOtpPurpose;
          otp_hash: string;
          expires_at: string;
          attempts?: number;
          max_attempts?: number;
          user_id?: string | null;
          verified_at?: string | null;
          consumed_at?: string | null;
          ip_address?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['otp_verifications']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          phone: string;
          email: string | null;
          address: string | null;
          area: string | null;
          logo_url: string | null;
          invoice_footer_note: string | null;
          status: DbOrgStatus;
          subscription_plan: string;
          subscription_status: DbSubscriptionStatus;
          subscription_starts_at: string | null;
          subscription_expires_at: string | null;
          created_via: DbOrgCreatedVia;
          created_by_user_id: string;
          status_reason: string | null;
          status_changed_at: string | null;
          status_changed_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          phone: string;
          email?: string | null;
          address?: string | null;
          area?: string | null;
          logo_url?: string | null;
          invoice_footer_note?: string | null;
          status?: DbOrgStatus;
          subscription_plan?: string;
          subscription_status?: DbSubscriptionStatus;
          subscription_starts_at?: string | null;
          subscription_expires_at?: string | null;
          created_via: DbOrgCreatedVia;
          created_by_user_id: string;
          status_reason?: string | null;
          status_changed_at?: string | null;
          status_changed_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['organizations']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      organization_counters: {
        Row: {
          organization_id: string;
          last_job_sequence: number;
          updated_at: string;
        };
        Insert: {
          organization_id: string;
          last_job_sequence?: number;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['organization_counters']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: DbMemberRole;
          can_collect_payment: boolean;
          status: DbMemberStatus;
          display_name: string | null;
          specialization: string[] | null;
          status_reason: string | null;
          suspended_at: string | null;
          deactivated_at: string | null;
          reactivated_at: string | null;
          status_changed_by: string | null;
          joined_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role: DbMemberRole;
          can_collect_payment?: boolean;
          status?: DbMemberStatus;
          display_name?: string | null;
          specialization?: string[] | null;
          status_reason?: string | null;
          suspended_at?: string | null;
          deactivated_at?: string | null;
          reactivated_at?: string | null;
          status_changed_by?: string | null;
          joined_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['organization_members']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      staff_invitations: {
        Row: {
          id: string;
          organization_id: string;
          invitee_name: string;
          mobile_number: string;
          target_role: Exclude<DbMemberRole, 'owner'>;
          can_collect_payment: boolean;
          specialization: string[] | null;
          status: DbInviteStatus;
          expires_at: string;
          invited_by_user_id: string;
          accepted_user_id: string | null;
          accepted_at: string | null;
          cancelled_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          invitee_name: string;
          mobile_number: string;
          target_role: Exclude<DbMemberRole, 'owner'>;
          can_collect_payment?: boolean;
          specialization?: string[] | null;
          status?: DbInviteStatus;
          expires_at: string;
          invited_by_user_id: string;
          accepted_user_id?: string | null;
          accepted_at?: string | null;
          cancelled_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['staff_invitations']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      customers: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          mobile_number: string;
          normalized_mobile: string;
          alt_phone: string | null;
          address: string | null;
          area: string | null;
          notes: string | null;
          status: DbCustomerStatus;
          created_by_member_id: string;
          archived_at: string | null;
          archived_by_member_id: string | null;
          reactivated_at: string | null;
          reactivated_by_member_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          name: string;
          mobile_number: string;
          normalized_mobile: string;
          alt_phone?: string | null;
          address?: string | null;
          area?: string | null;
          notes?: string | null;
          status?: DbCustomerStatus;
          created_by_member_id: string;
          archived_at?: string | null;
          archived_by_member_id?: string | null;
          reactivated_at?: string | null;
          reactivated_by_member_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['customers']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      appliances: {
        Row: {
          id: string;
          organization_id: string;
          customer_id: string;
          appliance_type: DbApplianceType;
          brand: string | null;
          model: string | null;
          serial_number: string | null;
          installation_date: string | null;
          warranty_expiry_date: string | null;
          notes: string | null;
          created_by_member_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          customer_id: string;
          appliance_type: DbApplianceType;
          brand?: string | null;
          model?: string | null;
          serial_number?: string | null;
          installation_date?: string | null;
          warranty_expiry_date?: string | null;
          notes?: string | null;
          created_by_member_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['appliances']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      service_jobs: {
        Row: {
          id: string;
          organization_id: string;
          job_number: string;
          customer_id: string;
          appliance_id: string;
          follow_up_of_job_id: string | null;
          service_type: string;
          issue_description: string;
          priority: DbJobPriority;
          status: DbJobStatus;
          previous_status: DbJobPrevStatus | null;
          status_reason_code: string | null;
          status_reason_note: string | null;
          scheduled_at: string | null;
          started_at: string | null;
          completed_at: string | null;
          cancelled_at: string | null;
          created_by_member_id: string;
          status_changed_by_member_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_number: string;
          customer_id: string;
          appliance_id: string;
          follow_up_of_job_id?: string | null;
          service_type: string;
          issue_description: string;
          priority?: DbJobPriority;
          status?: DbJobStatus;
          previous_status?: DbJobPrevStatus | null;
          status_reason_code?: string | null;
          status_reason_note?: string | null;
          scheduled_at?: string | null;
          started_at?: string | null;
          completed_at?: string | null;
          cancelled_at?: string | null;
          created_by_member_id: string;
          status_changed_by_member_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['service_jobs']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      job_technicians: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          member_id: string;
          assignment_role: DbJobAssignmentRole;
          assigned_by_member_id: string;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          member_id: string;
          assignment_role: DbJobAssignmentRole;
          assigned_by_member_id: string;
          assigned_at?: string;
        };
        Update: Partial<Database['public']['Tables']['job_technicians']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      job_technician_history: {
        Row: {
          id: number;
          organization_id: string;
          job_id: string;
          member_id: string;
          action:
            | 'assigned'
            | 'promoted_to_primary'
            | 'demoted_to_supporting'
            | 'unassigned'
            | 'reassigned_on_deactivation';
          previous_role: DbJobAssignmentRole | null;
          new_role: DbJobAssignmentRole | null;
          reason: string | null;
          actor_member_id: string;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          job_id: string;
          member_id: string;
          action:
            | 'assigned'
            | 'promoted_to_primary'
            | 'demoted_to_supporting'
            | 'unassigned'
            | 'reassigned_on_deactivation';
          previous_role?: DbJobAssignmentRole | null;
          new_role?: DbJobAssignmentRole | null;
          reason?: string | null;
          actor_member_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: DatabaseRelationship[];
      };
      job_status_history: {
        Row: {
          id: number;
          organization_id: string;
          job_id: string;
          from_status: DbJobStatus | null;
          to_status: DbJobStatus;
          reason_code: string | null;
          reason_note: string | null;
          is_workflow_exception: boolean;
          changed_by_member_id: string;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          job_id: string;
          from_status?: DbJobStatus | null;
          to_status: DbJobStatus;
          reason_code?: string | null;
          reason_note?: string | null;
          is_workflow_exception?: boolean;
          changed_by_member_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: DatabaseRelationship[];
      };
      job_work_notes: {
        Row: {
          id: number;
          organization_id: string;
          job_id: string;
          author_member_id: string;
          note: string;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          job_id: string;
          author_member_id: string;
          note: string;
          created_at?: string;
        };
        Update: never;
        Relationships: DatabaseRelationship[];
      };
      job_bills: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          bill_type: DbBillType;
          total_amount: number;
          service_charge: number;
          parts_cost: number;
          fixed_discount: number;
          final_bill: number;
          created_by_member_id: string;
          updated_by_member_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          bill_type: DbBillType;
          total_amount?: number;
          service_charge?: number;
          parts_cost?: number;
          fixed_discount?: number;
          final_bill: number;
          created_by_member_id: string;
          updated_by_member_id: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['job_bills']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      bill_correction_requests: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          bill_id: string;
          requested_by_member_id: string;
          proposed_bill_type: DbBillType;
          proposed_total_amount: number;
          proposed_service_charge: number;
          proposed_parts_cost: number;
          proposed_fixed_discount: number;
          proposed_final_bill: number;
          reason: string;
          status: DbCorrectionStatus;
          reviewed_by_member_id: string | null;
          review_note: string | null;
          reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          bill_id: string;
          requested_by_member_id: string;
          proposed_bill_type: DbBillType;
          proposed_total_amount?: number;
          proposed_service_charge?: number;
          proposed_parts_cost?: number;
          proposed_fixed_discount?: number;
          proposed_final_bill: number;
          reason: string;
          status?: DbCorrectionStatus;
          reviewed_by_member_id?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['bill_correction_requests']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      bill_correction_history: {
        Row: {
          id: number;
          organization_id: string;
          job_id: string;
          bill_id: string;
          correction_request_id: string | null;
          old_bill_snapshot: Json;
          new_bill_snapshot: Json;
          reason: string;
          corrected_by_member_id: string;
          created_at: string;
        };
        Insert: {
          organization_id: string;
          job_id: string;
          bill_id: string;
          correction_request_id?: string | null;
          old_bill_snapshot: Json;
          new_bill_snapshot: Json;
          reason: string;
          corrected_by_member_id: string;
          created_at?: string;
        };
        Update: never;
        Relationships: DatabaseRelationship[];
      };
      payments: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          bill_id: string | null;
          amount: number;
          payment_method: DbPaymentMethod;
          transaction_id: string | null;
          reference_note: string | null;
          payment_date: string;
          entry_at: string;
          collected_by_member_id: string;
          recorded_by_member_id: string;
          idempotency_key: string | null;
          status: DbPaymentStatus;
          voided_by_member_id: string | null;
          voided_at: string | null;
          void_reason: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          bill_id?: string | null;
          amount: number;
          payment_method: DbPaymentMethod;
          transaction_id?: string | null;
          reference_note?: string | null;
          payment_date: string;
          entry_at?: string;
          collected_by_member_id: string;
          recorded_by_member_id: string;
          idempotency_key?: string | null;
          status?: DbPaymentStatus;
          voided_by_member_id?: string | null;
          voided_at?: string | null;
          void_reason?: string | null;
        };
        Update: Partial<Database['public']['Tables']['payments']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      payment_correction_requests: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          payment_id: string;
          requested_by_member_id: string;
          proposed_details: Json | null;
          reason: string;
          status: DbCorrectionStatus;
          reviewed_by_member_id: string | null;
          review_note: string | null;
          reviewed_at: string | null;
          replacement_payment_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          payment_id: string;
          requested_by_member_id: string;
          proposed_details?: Json | null;
          reason: string;
          status?: DbCorrectionStatus;
          reviewed_by_member_id?: string | null;
          review_note?: string | null;
          reviewed_at?: string | null;
          replacement_payment_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['payment_correction_requests']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      refunds: {
        Row: {
          id: string;
          organization_id: string;
          job_id: string;
          bill_id: string | null;
          payment_id: string | null;
          refund_trigger: DbRefundTrigger;
          amount: number;
          refund_method: DbPaymentMethod;
          refund_date: string;
          transaction_reference: string | null;
          reason: string;
          idempotency_key: string | null;
          status: DbRefundStatus;
          requested_by_member_id: string;
          approved_by_member_id: string | null;
          approval_note: string | null;
          approved_at: string | null;
          rejected_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          job_id: string;
          bill_id?: string | null;
          payment_id?: string | null;
          refund_trigger: DbRefundTrigger;
          amount: number;
          refund_method: DbPaymentMethod;
          refund_date: string;
          transaction_reference?: string | null;
          reason: string;
          idempotency_key?: string | null;
          status?: DbRefundStatus;
          requested_by_member_id: string;
          approved_by_member_id?: string | null;
          approval_note?: string | null;
          approved_at?: string | null;
          rejected_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['refunds']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      support_access_sessions: {
        Row: {
          id: string;
          organization_id: string;
          super_admin_user_id: string;
          reason: string;
          status: DbSupportSessionStatus;
          approved_by_member_id: string | null;
          starts_at: string | null;
          expires_at: string | null;
          ended_at: string | null;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          super_admin_user_id: string;
          reason: string;
          status?: DbSupportSessionStatus;
          approved_by_member_id?: string | null;
          starts_at?: string | null;
          expires_at?: string | null;
          ended_at?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['support_access_sessions']['Insert']>;
        Relationships: DatabaseRelationship[];
      };
      audit_logs: {
        Row: {
          id: number;
          organization_id: string | null;
          actor_user_id: string;
          actor_member_id: string | null;
          actor_role: 'super_admin' | 'owner' | 'manager' | 'technician' | 'system';
          support_session_id: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          old_data: Json | null;
          new_data: Json | null;
          reason: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          organization_id?: string | null;
          actor_user_id: string;
          actor_member_id?: string | null;
          actor_role: 'super_admin' | 'owner' | 'manager' | 'technician' | 'system';
          support_session_id?: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          old_data?: Json | null;
          new_data?: Json | null;
          reason?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: never;
        Relationships: DatabaseRelationship[];
      };
    };
    Views: {
      v_job_financial_summary: {
        Row: {
          job_id: string;
          organization_id: string;
          job_number: string;
          job_status: DbJobStatus;
          bill_id: string | null;
          bill_exists: boolean;
          bill_type: DbBillType | null;
          raw_final_bill: number | null;
          effective_final_bill: number | null;
          total_paid: number;
          total_refunded: number;
          net_paid: number;
          pending_refund_amount: number;
          due_amount: number;
          refundable_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
        };
        Relationships: DatabaseRelationship[];
      };
    };
    Functions: {
      rpc_get_my_shops: {
        Args: Record<string, never>;
        Returns: {
          organization_id: string;
          shop_name: string;
          shop_status: DbOrgStatus;
          member_id: string;
          member_role: DbMemberRole;
          member_status: DbMemberStatus;
          can_collect_payment: boolean;
          is_accessible: boolean;
        }[];
      };
      rpc_get_dashboard_summary: {
        Args: {
          p_organization_id: string;
        };
        Returns: {
          organization_id: string;
          member_role: DbMemberRole;
          can_view_financials: boolean;
          bdt_today: string;
          total_customers: number;
          total_appliances: number;
          total_service_jobs: number;
          todays_jobs_count: number;
          todays_completed_count: number;
          monthly_collected_amount: number | null;
          today_collected_amount: number | null;
          total_outstanding_due: number | null;
          outstanding_jobs_count: number | null;
          status_breakdown: unknown;
          recent_jobs: unknown;
          outstanding_payments: unknown;
          technicians: unknown;
        }[];
      };
      rpc_update_shop_profile: {
        Args: {
          p_organization_id: string;
          p_name: string;
          p_phone: string;
          p_address?: string | null;
          p_area?: string | null;
          p_logo_url?: string | null;
          p_invoice_footer_note?: string | null;
          p_email?: string | null;
        };
        Returns: undefined;
      };
      rpc_request_support_access: {
        Args: {
          p_organization_id: string;
          p_reason: string;
        };
        Returns: string;
      };
      rpc_approve_support_access: {
        Args: {
          p_organization_id: string;
          p_session_id: string;
          p_duration_minutes?: number;
          p_approve?: boolean;
          p_rejection_reason?: string | null;
        };
        Returns: {
          session_id: string;
          status: DbSupportSessionStatus;
          starts_at: string | null;
          expires_at: string | null;
        }[];
      };
      rpc_end_or_revoke_support_access: {
        Args: {
          p_organization_id: string;
          p_session_id: string;
          p_reason?: string | null;
        };
        Returns: DbSupportSessionStatus;
      };
      rpc_invite_staff: {
        Args: {
          p_organization_id: string;
          p_invitee_name: string;
          p_mobile_number: string;
          p_target_role: Exclude<DbMemberRole, 'owner'>;
          p_can_collect_payment?: boolean;
          p_specialization?: string[] | null;
          p_expires_hours?: number;
        };
        Returns: string;
      };
      rpc_cancel_staff_invitation: {
        Args: {
          p_organization_id: string;
          p_invitation_id: string;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      rpc_suspend_staff: {
        Args: {
          p_organization_id: string;
          p_member_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      rpc_deactivate_staff: {
        Args: {
          p_organization_id: string;
          p_member_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      rpc_reactivate_staff: {
        Args: {
          p_organization_id: string;
          p_member_id: string;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      rpc_update_staff_role: {
        Args: {
          p_organization_id: string;
          p_member_id: string;
          p_new_role: Exclude<DbMemberRole, 'owner'>;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      rpc_set_technician_payment_permission: {
        Args: {
          p_organization_id: string;
          p_member_id: string;
          p_can_collect_payment: boolean;
          p_reason?: string | null;
        };
        Returns: undefined;
      };
      rpc_create_customer: {
        Args: {
          p_organization_id: string;
          p_name: string;
          p_mobile_number: string;
          p_alt_phone?: string | null;
          p_address?: string | null;
          p_area?: string | null;
          p_notes?: string | null;
        };
        Returns: {
          customer_id: string;
          normalized_mobile: string;
          duplicate_warning: boolean;
          duplicate_count: number;
          existing_matches: Json;
        }[];
      };
      rpc_update_customer: {
        Args: {
          p_organization_id: string;
          p_customer_id: string;
          p_name: string;
          p_mobile_number: string;
          p_alt_phone?: string | null;
          p_address?: string | null;
          p_area?: string | null;
          p_notes?: string | null;
        };
        Returns: {
          customer_id: string;
          normalized_mobile: string;
          duplicate_warning: boolean;
          duplicate_count: number;
        }[];
      };
      rpc_archive_or_reactivate_customer: {
        Args: {
          p_organization_id: string;
          p_customer_id: string;
          p_target_status: DbCustomerStatus;
          p_reason?: string | null;
        };
        Returns: DbCustomerStatus;
      };
      rpc_create_appliance: {
        Args: {
          p_organization_id: string;
          p_customer_id: string;
          p_appliance_type: DbApplianceType;
          p_brand?: string | null;
          p_model?: string | null;
          p_serial_number?: string | null;
          p_installation_date?: string | null;
          p_warranty_expiry_date?: string | null;
          p_notes?: string | null;
        };
        Returns: string;
      };
      rpc_update_appliance: {
        Args: {
          p_organization_id: string;
          p_appliance_id: string;
          p_customer_id: string;
          p_appliance_type: DbApplianceType;
          p_brand?: string | null;
          p_model?: string | null;
          p_serial_number?: string | null;
          p_installation_date?: string | null;
          p_warranty_expiry_date?: string | null;
          p_notes?: string | null;
        };
        Returns: string;
      };
      rpc_create_service_job: {
        Args: {
          p_organization_id: string;
          p_customer_id: string;
          p_appliance_id: string;
          p_service_type: string;
          p_issue_description: string;
          p_priority?: DbJobPriority;
          p_scheduled_at?: string | null;
          p_follow_up_of_job_id?: string | null;
          p_primary_technician_member_id?: string | null;
          p_supporting_technician_ids?: string[] | null;
        };
        Returns: {
          job_id: string;
          job_number: string;
          status: DbJobStatus;
        }[];
      };
      rpc_update_service_job: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_service_type: string;
          p_issue_description: string;
          p_priority?: DbJobPriority;
          p_scheduled_at?: string | null;
        };
        Returns: string;
      };
      rpc_assign_or_replace_technicians: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_primary_technician_member_id?: string | null;
          p_supporting_technician_ids?: string[];
          p_reason?: string | null;
        };
        Returns: {
          job_id: string;
          new_job_status: DbJobStatus;
          primary_member_id: string | null;
          supporting_count: number;
        }[];
      };
      rpc_transition_job_status: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_new_status: DbJobStatus;
          p_reason_code?: string | null;
          p_reason_note?: string | null;
          p_is_workflow_exception?: boolean;
        };
        Returns: {
          job_id: string;
          old_status: DbJobStatus;
          new_status: DbJobStatus;
        }[];
      };
      rpc_add_job_work_note: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_note: string;
        };
        Returns: number;
      };
      rpc_upsert_job_bill: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_bill_type: DbBillType;
          p_total_amount?: number;
          p_service_charge?: number;
          p_parts_cost?: number;
          p_fixed_discount?: number;
        };
        Returns: {
          job_id: string;
          bill_id: string;
          bill_type: DbBillType;
          final_bill: number;
          total_paid: number;
          total_refunded: number;
          net_paid: number;
          due_amount: number;
          refundable_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
        }[];
      };
      rpc_record_payment: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_amount: number;
          p_payment_method: DbPaymentMethod;
          p_payment_date: string;
          p_collected_by_member_id?: string | null;
          p_transaction_id?: string | null;
          p_reference_note?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: {
          payment_id: string;
          job_id: string;
          bill_id: string | null;
          amount: number;
          total_paid: number;
          net_paid: number;
          due_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
          is_duplicate_retry: boolean;
        }[];
      };
      rpc_request_payment_correction: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_payment_id: string;
          p_reason: string;
          p_proposed_details?: Json | null;
        };
        Returns: string;
      };
      rpc_void_or_reverse_payment: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_payment_id: string;
          p_reason: string;
          p_correction_request_id?: string | null;
        };
        Returns: {
          payment_id: string;
          total_paid: number;
          total_refunded: number;
          net_paid: number;
          due_amount: number;
          refundable_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
        }[];
      };
      rpc_review_payment_correction: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_correction_request_id: string;
          p_approve: boolean;
          p_review_note?: string | null;
          p_record_replacement?: boolean;
          p_replacement_amount?: number | null;
          p_replacement_method?: DbPaymentMethod | null;
          p_replacement_date?: string | null;
          p_replacement_collected_by?: string | null;
          p_replacement_transaction_id?: string | null;
          p_replacement_reference_note?: string | null;
          p_replacement_idempotency_key?: string | null;
        };
        Returns: {
          request_id: string;
          request_status: DbCorrectionStatus;
          voided_payment_id: string | null;
          replacement_payment_id: string | null;
          due_amount: number;
          refundable_amount: number;
        }[];
      };
      rpc_request_bill_correction: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_proposed_bill_type: DbBillType;
          p_proposed_total_amount?: number;
          p_proposed_service_charge?: number;
          p_proposed_parts_cost?: number;
          p_proposed_fixed_discount?: number;
          p_reason?: string | null;
        };
        Returns: string;
      };
      rpc_apply_or_review_bill_correction: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_correction_request_id?: string | null;
          p_approve?: boolean;
          p_review_note?: string | null;
          p_direct_bill_type?: DbBillType | null;
          p_direct_total_amount?: number;
          p_direct_service_charge?: number;
          p_direct_parts_cost?: number;
          p_direct_fixed_discount?: number;
          p_direct_reason?: string | null;
        };
        Returns: {
          bill_id: string;
          final_bill: number | null;
          total_paid: number;
          total_refunded: number;
          net_paid: number;
          due_amount: number;
          refundable_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
        }[];
      };
      rpc_request_refund: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_refund_trigger: DbRefundTrigger;
          p_amount: number;
          p_refund_method: DbPaymentMethod;
          p_refund_date: string;
          p_reason: string;
          p_payment_id?: string | null;
          p_transaction_reference?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: {
          refund_id: string;
          status: DbRefundStatus;
          refundable_amount: number;
          pending_refund_amount: number;
          available_to_refund: number;
          is_duplicate_retry: boolean;
        }[];
      };
      rpc_review_refund: {
        Args: {
          p_organization_id: string;
          p_job_id: string;
          p_refund_id: string;
          p_approve: boolean;
          p_approval_note?: string | null;
          p_transaction_reference?: string | null;
        };
        Returns: {
          refund_id: string;
          status: DbRefundStatus;
          total_paid: number;
          total_refunded: number;
          net_paid: number;
          due_amount: number;
          refundable_amount: number;
          pending_refund_amount: number;
          job_payment_status:
            | 'Unbilled'
            | 'Advance Collected'
            | 'Unpaid'
            | 'Partial'
            | 'Paid'
            | 'No Charge';
        }[];
      };
    };
  };
}
