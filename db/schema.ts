import {sqliteTable,text,integer,real,uniqueIndex,primaryKey,index} from "drizzle-orm/sqlite-core";
export const settings = sqliteTable("course_settings",{
 slug:text().primaryKey(), title:text(), blurb:text(), outcome:text(), days:text(), schedule:text().notNull().default(""), mode:text().notNull().default(""), batch:text().notNull().default("batch-1"), status:text().notNull().default("soon")
});
export const applications = sqliteTable("applications",{
 id:text().primaryKey(), tokenHash:text("token_hash").notNull(), slug:text().notNull(), batch:text().notNull(),
 name:text().notNull(), email:text().notNull(), college:text().notNull(),
 createdAt:text("created_at").notNull(), amount:integer().notNull(), orderId:text("order_id").unique(), paymentId:text("payment_id").unique(),
 studentUserId:text("student_user_id"),
 submittedByUserId:text("submitted_by_user_id"),
 classAccess:integer("class_access").notNull().default(0),
 reviewState:text("review_state").notNull().default("submitted"),
 paymentOrderMode:text("payment_order_mode"),
 paymentState:text("payment_state").notNull().default("unpaid"),
 privacyVersion:text("privacy_version"),
 formAnswers:text("form_answers").notNull().default("{}"),
},t=>[uniqueIndex("applications_course_batch_email").on(t.slug,t.batch,t.email),index("applications_student_user").on(t.studentUserId)]);

export const classSessions = sqliteTable("class_sessions",{
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),
 startsAt:text("starts_at").notNull().default(""),endsAt:text("ends_at").notNull().default(""),
 liveUrl:text("live_url").notNull().default(""),replayUrl:text("replay_url").notNull().default(""),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);

export const courseBanners = sqliteTable("course_banners",{
 slug:text().notNull(),batch:text().notNull(),faculty:text().notNull().default(""),
 qualification:text().notNull().default(""),profile:text().notNull().default(""),
 photo:text().notNull().default(""),startsAt:text("starts_at").notNull().default(""),
 timing:text().notNull().default(""),visible:integer().notNull().default(1)
},t=>[primaryKey({columns:[t.slug,t.batch]})]);

export const facultyProfiles = sqliteTable("faculty_profiles",{
 id:text().primaryKey(), email:text().notNull().unique(), name:text().notNull(),
 department:text().notNull(), designation:text().notNull(), qualification:text().notNull().default(""), bio:text().notNull().default(""),
 active:integer().notNull().default(1), createdAt:text("created_at").notNull(),
});
export const facultyPayoutAccounts=sqliteTable("faculty_payout_accounts",{
 facultyId:text("faculty_id").primaryKey().notNull().references(()=>facultyProfiles.id,{onDelete:"cascade"}),
 encryptedDetails:text("encrypted_details").notNull(),updatedAt:text("updated_at").notNull(),
});
export const facultyProposals = sqliteTable("faculty_proposals",{
 id:text().primaryKey(), facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),
 title:text().notNull(), track:text().notNull(), format:text().notNull(),
 summary:text().notNull(), outcome:text().notNull(), level:text().notNull(), tools:text().notNull(),
 syllabusUrl:text("syllabus_url").notNull().default(""), days:text().notNull(),
 status:text().notNull().default("submitted"), createdAt:text("created_at").notNull(),
},t=>[index("faculty_proposals_owner").on(t.facultyId)]);
export const facultyAssignments = sqliteTable("faculty_assignments",{
 slug:text().notNull(), batch:text().notNull(), facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),
 earned:integer().notNull().default(0), paid:integer().notNull().default(0),
},t=>[primaryKey({columns:[t.slug,t.batch]}),index("faculty_assignments_owner").on(t.facultyId)]);
export const facultyProgress = sqliteTable("faculty_progress",{
 slug:text().notNull(), batch:text().notNull(), day:integer().notNull(), completedAt:text("completed_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);

export const siteControls = sqliteTable("site_controls",{
 id:integer().primaryKey(),
 intakePaused:integer("intake_paused").notNull().default(0),
 announcement:text().notNull().default(""),
});

export const adminSettings = sqliteTable("admin_settings",{
 key:text().primaryKey(),value:text().notNull(),updatedAt:text("updated_at").notNull(),
});

export const adminAudit = sqliteTable("admin_audit",{
 id:integer().primaryKey({autoIncrement:true}),actor:text().notNull(),action:text().notNull(),
 target:text().notNull(),createdAt:text("created_at").notNull(),
 previous:text(),next:text(),
});

export const applicantNotes = sqliteTable("applicant_notes",{
 id:integer().primaryKey({autoIncrement:true}),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 note:text().notNull(),actor:text().notNull(),createdAt:text("created_at").notNull(),
},t=>[index("applicant_notes_application").on(t.applicationId)]);

export const batchRules = sqliteTable("batch_rules",{
 slug:text().notNull(),batch:text().notNull(),applicationLimit:integer("application_limit").notNull().default(0),
 closesAt:text("closes_at").notNull().default(""),paymentPaused:integer("payment_paused").notNull().default(0),
 feePaise:integer("fee_paise"),formFields:text("form_fields").notNull().default("[]"),formVersion:integer("form_version").notNull().default(0),
},t=>[primaryKey({columns:[t.slug,t.batch]})]);

export const learningRecords = sqliteTable("learning_records",{
 applicationId:text("application_id").primaryKey().references(()=>applications.id,{onDelete:"cascade"}),
 attendance:text().notNull().default("[]"),score:integer(),result:text().notNull().default("pending"),
 certificateId:text("certificate_id").unique(),issuedAt:text("issued_at"),issuedName:text("issued_name"),issuedCourse:text("issued_course"),
});

export const courseCatalogue = sqliteTable("course_catalogue",{
 slug:text().primaryKey(),visibility:text().notNull().default("published"),
 definition:text(),
});
export const batchArchive = sqliteTable("batch_archive",{
 slug:text().notNull(),batch:text().notNull(),schedule:text().notNull(),mode:text().notNull(),status:text().notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch]})]);

export const facultyPayoutLog = sqliteTable("faculty_payout_log",{
 id:integer().primaryKey({autoIncrement:true}),slug:text().notNull(),batch:text().notNull(),
 facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),actor:text().notNull(),createdAt:text("created_at").notNull(),
 earnedBefore:integer("earned_before").notNull(),earnedAfter:integer("earned_after").notNull(),
 paidBefore:integer("paid_before").notNull(),paidAfter:integer("paid_after").notNull(),
});
export const facultyProposalReview = sqliteTable("faculty_proposal_review",{
 proposalId:text("proposal_id").primaryKey().references(()=>facultyProposals.id),note:text().notNull(),updatedAt:text("updated_at").notNull(),
});

export const batchLearningMaterial = sqliteTable("batch_learning_material",{
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),
 resourceTitle:text("resource_title").notNull().default(""),resourceUrl:text("resource_url").notNull().default(""),
 assignmentTitle:text("assignment_title").notNull().default(""),assignmentUrl:text("assignment_url").notNull().default(""),
 slidesTitle:text("slides_title").notNull().default(""),slidesUrl:text("slides_url").notNull().default(""),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);

export const adminStaff = sqliteTable("admin_staff",{
 email:text().primaryKey(),role:text().notNull(),active:integer().notNull().default(1),updatedAt:text("updated_at").notNull(),
});
export const applicantSupport = sqliteTable("applicant_support",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 type:text().notNull(),message:text().notNull(),status:text().notNull().default("open"),
 response:text().notNull().default(""),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("applicant_support_application").on(t.applicationId)]);

export const studentLearningProfiles = sqliteTable("student_learning_profiles",{
 userId:text("user_id").primaryKey(),preferences:text().notNull(),updatedAt:text("updated_at").notNull(),
});

export const reminderContacts = sqliteTable("reminder_contacts",{
 userId:text("user_id").primaryKey(),whatsapp:text().notNull().default(""),enabled:integer().notNull().default(0),
});
export const classReminderDispatch = sqliteTable("class_reminder_dispatch",{
 eventKey:text("event_key").primaryKey(),slug:text().notNull(),batch:text().notNull(),channel:text().notNull(),
 status:text().notNull(),updatedAt:text("updated_at").notNull(),
});

export const applicationBilling = sqliteTable("application_billing",{
 applicationId:text("application_id").primaryKey().notNull().references(()=>applications.id,{onDelete:"cascade"}),
 name:text().notNull(),addressLine:text("address_line").notNull(),addressExtra:text("address_extra").notNull().default(""),
 city:text().notNull(),state:text().notNull(),pin:text().notNull(),updatedAt:text("updated_at").notNull(),privacyVersion:text("privacy_version"),
});

export const facultyAccounts=sqliteTable("faculty_accounts",{
 id:text().primaryKey(),username:text().notNull().unique(),email:text().notNull().unique(),
 firstName:text("first_name").notNull(),lastName:text("last_name").notNull(),phone:text().notNull().default(""),
 password:text(),verifiedAt:integer("verified_at"),provider:text(),subject:text(),createdAt:integer("created_at").notNull(),
},t=>[uniqueIndex("faculty_oauth_identity").on(t.provider,t.subject)]);
export const facultySessions=sqliteTable("faculty_auth_sessions",{
 key:text().primaryKey(),accountId:text("account_id").notNull().references(()=>facultyAccounts.id,{onDelete:"cascade"}),expiresAt:integer("expires_at").notNull(),
},t=>[index("faculty_session_expiry").on(t.expiresAt)]);
export const facultyVerifications=sqliteTable("faculty_email_verifications",{
 key:text().primaryKey(),accountId:text("account_id").notNull().unique().references(()=>facultyAccounts.id,{onDelete:"cascade"}),expiresAt:integer("expires_at").notNull(),
},t=>[index("faculty_verification_expiry").on(t.expiresAt)]);
export const facultyOAuthAttempts=sqliteTable("faculty_oauth_attempts",{
 key:text().primaryKey(),provider:text().notNull(),verifier:text().notNull(),returnView:text("return_view").notNull(),expiresAt:integer("expires_at").notNull(),
},t=>[index("faculty_oauth_attempt_expiry").on(t.expiresAt)]);
export const facultyRate=sqliteTable("faculty_auth_rate",{
 key:text().primaryKey(),window:integer().notNull(),hits:integer().notNull(),
},t=>[index("faculty_rate_window").on(t.window)]);

export const portalSessions=sqliteTable("portal_sessions",{
 key:text().primaryKey(),role:text().notNull(),account:text().notNull(),expiresAt:integer("expires_at").notNull(),
},t=>[index("portal_session_expiry").on(t.expiresAt)]);

export const ownerAdminCredentials=sqliteTable("owner_admin_credentials",{
 email:text().primaryKey(),password:text(),googleSubject:text("google_subject"),updatedAt:integer("updated_at").notNull(),
});
export const delegatedAdmins=sqliteTable("delegated_admins",{
 id:text().primaryKey(),email:text().notNull().unique(),googleSubject:text("google_subject"),
 addedBy:text("added_by").notNull(),createdAt:text("created_at").notNull(),
});
export const ownerAdminGoogleAttempts=sqliteTable("owner_admin_google_attempts",{
 key:text().primaryKey(),verifier:text().notNull(),nonce:text().notNull(),expiresAt:integer("expires_at").notNull(),
},t=>[index("owner_admin_google_attempt_expiry").on(t.expiresAt)]);

export const studentWishlist=sqliteTable("student_wishlist",{
 studentId:text("student_id").notNull(),slug:text().notNull(),createdAt:integer("created_at").notNull(),
},t=>[primaryKey({columns:[t.studentId,t.slug]})]);

export const studentAccounts = sqliteTable("student_accounts",{
 id:text().primaryKey(),username:text().notNull().unique(),email:text().notNull(),fullName:text("full_name").notNull(),
 password:text().notNull(),createdAt:integer("created_at").notNull(),
});

export const studentGoogleIdentities = sqliteTable("student_google_identities",{
 subject:text().primaryKey(),studentId:text("student_id").notNull().unique().references(()=>studentAccounts.id,{onDelete:"cascade"}),
 createdAt:integer("created_at").notNull(),
});
export const studentGoogleAttempts = sqliteTable("student_google_attempts",{
 key:text().primaryKey(),verifier:text().notNull(),nonce:text().notNull(),returnTo:text("return_to").notNull(),
 linkStudentId:text("link_student_id"),linkSession:text("link_session"),expiresAt:integer("expires_at").notNull(),
},t=>[index("student_google_expiry").on(t.expiresAt)]);

export const studentOnboarding=sqliteTable("student_onboarding",{
 studentId:text("student_id").primaryKey().references(()=>studentAccounts.id,{onDelete:"cascade"}),
 phone:text().notNull().default(""),collegeType:text("college_type").notNull().default("other"),
 collegeName:text("college_name").notNull().default(""),programme:text().notNull().default(""),academicYear:text("academic_year").notNull().default(""),
 collegeIdKey:text("college_id_key").notNull().default(""),idStatus:text("id_status").notNull().default("none"),
 completedAt:text("completed_at").notNull(),reviewedAt:text("reviewed_at").notNull().default(""),
 emailVerifiedAt:text("email_verified_at").notNull().default(""),verifiedPhone:text("verified_phone").notNull().default(""),privacyVersion:text("privacy_version"),
},t=>[index("student_onboarding_id_status").on(t.idStatus)]);
export const facultyOnboarding=sqliteTable("faculty_onboarding",{
 accountId:text("account_id").primaryKey().references(()=>facultyAccounts.id,{onDelete:"cascade"}),
 phone:text().notNull().default(""),department:text().notNull(),designation:text().notNull(),qualification:text().notNull(),
 bio:text().notNull().default(""),completedAt:text("completed_at").notNull(),
});

export const contactOtps=sqliteTable("contact_otps",{
 studentId:text("student_id").notNull(),channel:text().notNull(),target:text().notNull(),codeHash:text("code_hash").notNull(),
 expiresAt:integer("expires_at").notNull(),attempts:integer().notNull().default(0),sentAt:integer("sent_at").notNull(),
},t=>[primaryKey({columns:[t.studentId,t.channel]})]);
export const studentNotifications=sqliteTable("student_notifications",{
 id:text().primaryKey(),studentId:text("student_id").notNull(),kind:text().notNull(),title:text().notNull(),body:text().notNull().default(""),
 href:text().notNull().default(""),createdAt:integer("created_at").notNull(),readAt:integer("read_at"),
},t=>[index("student_notifications_student").on(t.studentId,t.createdAt)]);

export const assessments=sqliteTable("assessments",{
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),title:text().notNull(),questions:text().notNull(),
 passPercent:integer("pass_percent").notNull().default(50),durationMinutes:integer("duration_minutes").notNull().default(30),updatedAt:integer("updated_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);
export const assessmentMarking=sqliteTable("assessment_marking",{
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),penalty:real().notNull().default(0),updatedAt:integer("updated_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);
export const assessmentAttempts=sqliteTable("assessment_attempts",{
 applicationId:text("application_id").notNull(),slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),answers:text().notNull(),
 correct:integer().notNull(),total:integer().notNull(),scorePercent:integer("score_percent").notNull(),submittedAt:integer("submitted_at").notNull(),status:text().notNull().default("submitted"),violations:integer().notNull().default(0),
},t=>[primaryKey({columns:[t.applicationId,t.day]}),index("assessment_attempts_batch").on(t.slug,t.batch,t.day)]);
export const assessmentSessions=sqliteTable("assessment_sessions",{
 applicationId:text("application_id").notNull(),day:integer().notNull(),startedAt:integer("started_at").notNull(),deadline:integer().notNull(),
 answers:text().notNull().default("[]"),violations:integer().notNull().default(0),log:text().notNull().default("[]"),
},t=>[primaryKey({columns:[t.applicationId,t.day]})]);

export const courseCodes=sqliteTable("course_codes",{
 slug:text().primaryKey(),code:text().notNull(),createdAt:text("created_at").notNull(),
},t=>[uniqueIndex("course_codes_code").on(t.code)]);
export const batchCodes=sqliteTable("batch_codes",{
 slug:text().notNull(),batch:text().notNull(),code:text().notNull(),startDate:text("start_date").notNull(),
 nextSerial:integer("next_serial").notNull().default(1),createdAt:text("created_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch]}),uniqueIndex("batch_codes_code").on(t.code)]);

// ---- Swarm 2 additive tables (migrations 0033, 0034) ----
export const seatHolds=sqliteTable("seat_holds",{
 applicationId:text("application_id").primaryKey().references(()=>applications.id,{onDelete:"cascade"}),slug:text().notNull(),batch:text().notNull(),
 heldAt:integer("held_at").notNull(),expiresAt:integer("expires_at").notNull(),status:text().notNull().default("active"),updatedAt:integer("updated_at").notNull(),
},t=>[index("seat_holds_batch_status").on(t.slug,t.batch,t.status,t.expiresAt)]);
export const latePayments=sqliteTable("late_payments",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 orderId:text("order_id"),paymentId:text("payment_id").unique(),amount:integer().notNull(),paymentMode:text("payment_mode").notNull(),
 reason:text().notNull(),status:text().notNull().default("pending_admin"),targetBatch:text("target_batch"),resolvedBy:text("resolved_by"),resolvedAt:text("resolved_at"),createdAt:text("created_at").notNull(),
},t=>[index("late_payments_status").on(t.status,t.createdAt)]);
export const paymentRefunds=sqliteTable("payment_refunds",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 paymentId:text("payment_id"),gatewayRefundId:text("gateway_refund_id").unique(),amount:integer().notNull(),kind:text().notNull().default("standard"),
 status:text().notNull().default("requested"),reason:text().notNull().default(""),requestedBy:text("requested_by").notNull(),approvedBy:text("approved_by"),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("payment_refunds_application_status").on(t.applicationId,t.status)]);
export const paymentDisputes=sqliteTable("payment_disputes",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 paymentId:text("payment_id"),gatewayDisputeId:text("gateway_dispute_id").unique(),status:text().notNull().default("open"),
 accessPaused:integer("access_paused").notNull().default(1),linkedRefundId:text("linked_refund_id"),notes:text().notNull().default(""),
 openedAt:text("opened_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("payment_disputes_application_status").on(t.applicationId,t.status)]);
export const paymentWebhookEvents=sqliteTable("payment_webhook_events",{
 eventKey:text("event_key").primaryKey(),eventType:text("event_type").notNull(),paymentMode:text("payment_mode").notNull(),
 receivedAt:integer("received_at").notNull(),outcome:text().notNull(),
});
export const offlinePaymentProofs=sqliteTable("offline_payment_proofs",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 reference:text().notNull(),amount:integer().notNull(),proofKey:text("proof_key").notNull().default(""),status:text().notNull().default("submitted"),
 reviewedBy:text("reviewed_by"),reviewedAt:text("reviewed_at"),createdAt:text("created_at").notNull(),
},t=>[index("offline_payment_proofs_application").on(t.applicationId,t.status)]);

export const courseWaitlist=sqliteTable("course_waitlist",{
 id:text().primaryKey(),slug:text().notNull(),batch:text().notNull().default(""),email:text().notNull(),name:text().notNull().default(""),
 studentUserId:text("student_user_id"),status:text().notNull().default("waiting"),createdAt:text("created_at").notNull(),notifiedAt:text("notified_at"),
},t=>[uniqueIndex("course_waitlist_slug_batch_email").on(t.slug,t.batch,t.email)]);
export const batchLifecycleEvents=sqliteTable("batch_lifecycle_events",{
 id:text().primaryKey(),slug:text().notNull(),batch:text().notNull(),action:text().notNull(),reason:text().notNull(),
 previousSchedule:text("previous_schedule").notNull().default(""),newSchedule:text("new_schedule").notNull().default(""),
 affectedCount:integer("affected_count").notNull().default(0),messageBody:text("message_body").notNull(),actor:text().notNull(),createdAt:text("created_at").notNull(),
},t=>[index("batch_lifecycle_events_batch").on(t.slug,t.batch,t.createdAt)]);
export const bulkMessages=sqliteTable("bulk_messages",{
 id:text().primaryKey(),slug:text().notNull(),batch:text().notNull(),audience:text().notNull(),subject:text().notNull(),body:text().notNull(),
 recipientCount:integer("recipient_count").notNull().default(0),deliveredCount:integer("delivered_count").notNull().default(0),failedCount:integer("failed_count").notNull().default(0),
 actor:text().notNull(),createdAt:text("created_at").notNull(),
});
export const bulkMessageDeliveries=sqliteTable("bulk_message_deliveries",{
 id:text().primaryKey(),messageId:text("message_id").notNull().references(()=>bulkMessages.id,{onDelete:"cascade"}),
 recipientEmail:text("recipient_email").notNull(),studentUserId:text("student_user_id"),status:text().notNull(),error:text().notNull().default(""),createdAt:text("created_at").notNull(),
},t=>[index("bulk_message_deliveries_message_status").on(t.messageId,t.status)]);
export const meetingLinkHistory=sqliteTable("meeting_link_history",{
 id:text().primaryKey(),slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),oldUrl:text("old_url").notNull(),newUrl:text("new_url").notNull(),
 changedBy:text("changed_by").notNull(),changedAt:text("changed_at").notNull(),
},t=>[index("meeting_link_history_day").on(t.slug,t.batch,t.day)]);
export const marksDisputes=sqliteTable("marks_disputes",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),questionIndex:integer("question_index"),studentNote:text("student_note").notNull(),
 status:text().notNull().default("open"),resolutionNote:text("resolution_note").notNull().default(""),resolvedBy:text("resolved_by"),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("marks_disputes_batch_status").on(t.slug,t.batch,t.status)]);
export const assessmentQuestionAdjustments=sqliteTable("assessment_question_adjustments",{
 id:text().primaryKey(),slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),questionIndex:integer("question_index").notNull(),
 action:text().notNull(),previousAnswer:text("previous_answer"),newAnswer:text("new_answer"),reason:text().notNull(),
 affectedAttempts:integer("affected_attempts").notNull().default(0),actor:text().notNull(),createdAt:text("created_at").notNull(),
},t=>[index("assessment_question_adjustments_day").on(t.slug,t.batch,t.day)]);
export const makeupRequests=sqliteTable("makeup_requests",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 kind:text().notNull(),day:integer(),reason:text().notNull(),requestedUntil:text("requested_until").notNull().default(""),
 status:text().notNull().default("pending"),decisionNote:text("decision_note").notNull().default(""),decidedBy:text("decided_by"),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("makeup_requests_application_status").on(t.applicationId,t.status)]);
export const proctoringFlagReviews=sqliteTable("proctoring_flag_reviews",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),flagSummary:text("flag_summary").notNull(),status:text().notNull().default("pending"),
 studentReply:text("student_reply").notNull().default(""),reviewerNote:text("reviewer_note").notNull().default(""),reviewedBy:text("reviewed_by"),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("proctoring_flag_reviews_batch_status").on(t.slug,t.batch,t.status)]);
export const courseFeedback=sqliteTable("course_feedback",{
 id:text().primaryKey(),applicationId:text("application_id").notNull().unique().references(()=>applications.id,{onDelete:"cascade"}),
 slug:text().notNull(),batch:text().notNull(),rating:integer().notNull(),paceRating:integer("pace_rating").notNull().default(0),
 comment:text().notNull().default(""),createdAt:text("created_at").notNull(),
},t=>[index("course_feedback_batch").on(t.slug,t.batch)]);
export const certificateLifecycle=sqliteTable("certificate_lifecycle",{
 certificateId:text("certificate_id").primaryKey(),applicationId:text("application_id").notNull().references(()=>applications.id,{onDelete:"cascade"}),
 state:text().notNull().default("active"),replacedByCertificateId:text("replaced_by_certificate_id"),replacesCertificateId:text("replaces_certificate_id"),
 reason:text().notNull().default(""),actor:text().notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("certificate_lifecycle_application").on(t.applicationId,t.updatedAt)]);
export const deviceCheckLogs=sqliteTable("device_check_logs",{
 id:text().primaryKey(),studentUserId:text("student_user_id").notNull(),applicationId:text("application_id"),
 cameraOk:integer("camera_ok").notNull().default(0),micOk:integer("mic_ok").notNull().default(0),fullscreenOk:integer("fullscreen_ok").notNull().default(0),
 networkOk:integer("network_ok").notNull().default(0),checkedAt:text("checked_at").notNull(),
},t=>[index("device_check_logs_student").on(t.studentUserId,t.checkedAt)]);
export const supportThreadMessages=sqliteTable("support_thread_messages",{
 id:text().primaryKey(),ticketId:text("ticket_id").notNull().references(()=>applicantSupport.id,{onDelete:"cascade"}),
 senderRole:text("sender_role").notNull(),senderId:text("sender_id").notNull(),isInternal:integer("is_internal").notNull().default(0),
 body:text().notNull(),createdAt:text("created_at").notNull(),
},t=>[index("support_thread_messages_ticket").on(t.ticketId,t.createdAt)]);
export const supportTicketSla=sqliteTable("support_ticket_sla",{
 ticketId:text("ticket_id").primaryKey().references(()=>applicantSupport.id,{onDelete:"cascade"}),
 firstReplyDueAt:text("first_reply_due_at").notNull(),firstRepliedAt:text("first_replied_at"),escalated:integer().notNull().default(0),
});
export const studentDataRequests=sqliteTable("student_data_requests",{
 id:text().primaryKey(),studentUserId:text("student_user_id").notNull(),email:text().notNull(),kind:text().notNull(),
 status:text().notNull().default("requested"),hasPaidOrCertified:integer("has_paid_or_certified").notNull().default(0),
 note:text().notNull().default(""),resolutionNote:text("resolution_note").notNull().default(""),reviewedBy:text("reviewed_by"),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("student_data_requests_student_status").on(t.studentUserId,t.status)]);
export const dailyReconciliationReports=sqliteTable("daily_reconciliation_reports",{
 reportDate:text("report_date").primaryKey(),capturedCount:integer("captured_count").notNull().default(0),capturedPaise:integer("captured_paise").notNull().default(0),
 offlineCount:integer("offline_count").notNull().default(0),offlinePaise:integer("offline_paise").notNull().default(0),
 refundCount:integer("refund_count").notNull().default(0),refundPaise:integer("refund_paise").notNull().default(0),
 mismatchCount:integer("mismatch_count").notNull().default(0),notes:text().notNull().default(""),generatedBy:text("generated_by").notNull(),generatedAt:text("generated_at").notNull(),
});
export const facultyPayoutStatements=sqliteTable("faculty_payout_statements",{
 id:text().primaryKey(),facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),slug:text().notNull(),batch:text().notNull(),
 grossPaise:integer("gross_paise").notNull(),tdsBps:integer("tds_bps").notNull().default(1000),tdsPaise:integer("tds_paise").notNull(),netPaise:integer("net_paise").notNull(),
 status:text().notNull().default("draft"),reference:text().notNull().default(""),issuedBy:text("issued_by").notNull(),issuedAt:text("issued_at").notNull(),
},t=>[index("faculty_payout_statements_faculty").on(t.facultyId,t.issuedAt)]);
export const batchCompletionChecklists=sqliteTable("batch_completion_checklists",{
 slug:text().notNull(),batch:text().notNull(),itemsJson:text("items_json").notNull().default("{}"),updatedBy:text("updated_by").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch]})]);

// ---- Swarm 3 additive tables (migration 0035) ----
export const passwordResetTokens=sqliteTable("password_reset_tokens",{
 tokenHash:text("token_hash").primaryKey(),role:text().notNull(),accountId:text("account_id").notNull(),email:text().notNull(),
 expiresAt:integer("expires_at").notNull(),usedAt:integer("used_at"),createdAt:integer("created_at").notNull(),
},t=>[index("password_reset_tokens_account").on(t.role,t.accountId,t.expiresAt),index("password_reset_tokens_expiry").on(t.expiresAt)]);
export const facultyBatchInvites=sqliteTable("faculty_batch_invites",{
 id:text().primaryKey(),facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),slug:text().notNull(),batch:text().notNull(),
 status:text().notNull().default("pending"),note:text().notNull().default(""),createdAt:text("created_at").notNull(),decidedAt:text("decided_at"),
},t=>[uniqueIndex("faculty_batch_invites_unique").on(t.facultyId,t.slug,t.batch)]);
export const facultyAgreements=sqliteTable("faculty_agreements",{
 id:text().primaryKey(),facultyId:text("faculty_id").notNull().references(()=>facultyProfiles.id),version:text().notNull(),signedName:text("signed_name").notNull(),
 textHash:text("text_hash").notNull(),signedAt:text("signed_at").notNull(),
},t=>[uniqueIndex("faculty_agreements_unique").on(t.facultyId,t.version)]);
export const staffHandoverNotes=sqliteTable("staff_handover_notes",{
 id:text("id").primaryKey(),
 shiftLabel:text("shift_label").notNull().default(""),
 note:text("note").notNull(),
 authorEmail:text("author_email").notNull(),
 authorRole:text("author_role").notNull(),
 createdAt:text("created_at").notNull(),
});

// Scenario scope B (faculty and staff). Mirrors drizzle/0040_scenarios_staff.sql.
export const conductReports=sqliteTable("conduct_reports",{
 id:text().primaryKey(),reporterId:text("reporter_id").notNull(),kind:text().notNull(),applicationId:text("application_id"),
 slug:text().notNull().default(""),batch:text().notNull().default(""),body:text().notNull(),status:text().notNull().default("open"),
 adminNote:text("admin_note").notNull().default(""),reviewedBy:text("reviewed_by"),createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("conduct_reports_status").on(t.status,t.createdAt)]);
export const classSessionBackups=sqliteTable("class_session_backups",{
 slug:text().notNull(),batch:text().notNull(),day:integer().notNull(),backupUrl:text("backup_url").notNull().default(""),dialIn:text("dial_in").notNull().default(""),
 note:text().notNull().default(""),updatedBy:text("updated_by").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[primaryKey({columns:[t.slug,t.batch,t.day]})]);
export const officeHourSlots=sqliteTable("office_hour_slots",{
 id:text().primaryKey(),facultyId:text("faculty_id").notNull(),slug:text().notNull(),batch:text().notNull(),startsAt:text("starts_at").notNull(),endsAt:text("ends_at").notNull(),
 joinUrl:text("join_url").notNull().default(""),note:text().notNull().default(""),cancelled:integer().notNull().default(0),createdAt:text("created_at").notNull(),
},t=>[index("office_hour_slots_batch").on(t.slug,t.batch,t.startsAt)]);
export const finalAssessmentResults=sqliteTable("final_assessment_results",{
 applicationId:text("application_id").primaryKey(),slug:text().notNull(),batch:text().notNull(),scorePercent:integer("score_percent"),resultUrl:text("result_url").notNull().default(""),
 note:text().notNull().default(""),enteredBy:text("entered_by").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("final_assessment_results_batch").on(t.slug,t.batch)]);
export const supportReplyTemplates=sqliteTable("support_reply_templates",{
 id:text().primaryKey(),title:text().notNull(),body:text().notNull(),active:integer().notNull().default(1),createdBy:text("created_by").notNull(),createdAt:text("created_at").notNull(),
});
export const conductCases=sqliteTable("conduct_cases",{
 id:text().primaryKey(),subjectKind:text("subject_kind").notNull(),subjectRef:text("subject_ref").notNull(),summary:text().notNull(),
 status:text().notNull().default("open"),outcome:text().notNull().default(""),openedBy:text("opened_by").notNull(),
 createdAt:text("created_at").notNull(),updatedAt:text("updated_at").notNull(),
},t=>[index("conduct_cases_status_idx").on(t.status,t.createdAt)]);
export const programs=sqliteTable("programs",{
 slug:text().primaryKey(),name:text().notNull(),tagline:text().notNull().default(""),description:text().notNull().default(""),audience:text().notNull().default(""),
 stageOrder:integer("stage_order").notNull().default(100),colour:text().notNull().default("#0f766e"),glb:integer().notNull().default(0),visible:integer().notNull().default(1),createdAt:text("created_at").notNull().default(""),
});
export const courseProgramLinks=sqliteTable("course_programs",{slug:text().primaryKey(),program:text().notNull()});
export const courseSubjects=sqliteTable("course_subjects",{slug:text().primaryKey(),track:text().notNull()});
export const institutionEnquiries=sqliteTable("institution_enquiries",{
 id:text().primaryKey(),createdAt:text("created_at").notNull(),institution:text().notNull(),kind:text().notNull().default(""),person:text().notNull(),role:text().notNull().default(""),
 email:text().notNull(),phone:text().notNull().default(""),city:text().notNull().default(""),audience:text().notNull().default(""),expectedStudents:text("expected_students").notNull().default(""),
 message:text().notNull().default(""),status:text().notNull().default("new"),
},t=>[index("institution_enquiries_created").on(t.createdAt)]);
