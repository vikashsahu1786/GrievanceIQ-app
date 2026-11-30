import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  AIAnalysisResult,
  Complaint,
  DEPARTMENTS,
  Department,
  UNVERIFIED_WARD,
} from '../types/grievance';
import { QUICK_TEST_TEMPLATES } from '../data/seedData';
import { detectPIIInText } from '../utils/privacy';
import { findSimilarComplaints } from '../utils/similarity';
import { analyzeComplaintWithAI } from '../services/aiService';
import { generateTrackingId } from '../utils/storage';
import {
  AIDemoNotice,
  DataSourceText,
  PriorityText,
  PrivacyProtectionBanner,
  WardText,
} from './StatusIndicator';

interface RegisterComplaintViewProps {
  existingComplaints: Complaint[];
  onComplaintCreated: (complaint: Complaint) => void;
  onTrackById: (id: string) => void;
  onInspectComplaint: (complaint: Complaint) => void;
}

export function RegisterComplaintView({
  existingComplaints,
  onComplaintCreated,
  onTrackById,
  onInspectComplaint,
}: RegisterComplaintViewProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [ward, setWard] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [userDepartment, setUserDepartment] = useState<'' | Department>('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(true);

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [aiPreview, setAiPreview] = useState<AIAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [createdComplaint, setCreatedComplaint] = useState<Complaint | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Isolate real complaints from demo data for similarity and AI comparison
  const realExistingComplaints = useMemo(
    () => existingComplaints.filter((c) => c.dataSource === 'real'),
    [existingComplaints]
  );

  const piiInDescription = useMemo(
    () => detectPIIInText(`${title} ${description} ${location}`),
    [title, description, location]
  );

  const instantSimilar = useMemo(() => {
    const resolvedWard = ward.trim();
    return findSimilarComplaints(
      {
        title,
        description,
        location: resolvedWard ? `${location} ${resolvedWard}` : location,
        department: userDepartment || undefined,
        dataSource: 'real',
      },
      realExistingComplaints,
      36
    );
  }, [title, description, location, ward, userDepartment, realExistingComplaints]);

  const applyTemplate = (tpl: (typeof QUICK_TEST_TEMPLATES)[number]) => {
    setTitle(tpl.title);
    setDescription(tpl.description);
    setLocation(tpl.location);
    setWard(tpl.ward);
    setUserDepartment('');
    setFullName('Jordan Patel');
    setEmail('jordan.patel@civicmail.org');
    setPhone('(555) 481-2290');
    setFormErrors({});
    setAiError(null);
    setAiPreview(null);
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};
    if (title.trim().length < 6) {
      errors.title = 'Please enter a concise subject (at least 6 characters).';
    }
    if (description.trim().length < 20) {
      errors.description = 'Please describe the issue in at least 20 characters for root-cause analysis.';
    }
    if (location.trim().length < 3) {
      errors.location = 'Please provide a street address, landmark, or service point.';
    }
    if (fullName.trim().length < 2) {
      errors.fullName = 'Reporter name is required (masked automatically in public views).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = 'Enter a valid contact email address.';
    }
    if (phone.replace(/\D/g, '').length < 7) {
      errors.phone = 'Enter a valid phone number (at least 7 digits).';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleRunPreview = async () => {
    if (title.trim().length < 6 || description.trim().length < 15 || location.trim().length < 2) {
      setAiError('Enter a complaint title, location, and at least 15 characters of description before running AI triage.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const wardLabel = ward.trim() || UNVERIFIED_WARD;
      const result = await analyzeComplaintWithAI({
        title,
        description,
        location: `${location.trim()} (Ward: ${wardLabel})`,
        incidentDate,
        userDepartment: userDepartment || undefined,
        existingComplaints: realExistingComplaints,
      });
      setAiPreview(result);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI analysis preview failed.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent, skipLiveAiOnFailure = false) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setAiError(null);

    const exactLocation = location.trim();
    const resolvedWard = ward.trim() || UNVERIFIED_WARD;

    let finalAnalysis: AIAnalysisResult | undefined = aiPreview ?? undefined;

    if (!finalAnalysis && !skipLiveAiOnFailure) {
      try {
        finalAnalysis = await analyzeComplaintWithAI({
          title,
          description,
          location: `${exactLocation} (Ward: ${resolvedWard})`,
          incidentDate,
          userDepartment: userDepartment || undefined,
          existingComplaints: realExistingComplaints,
        });
      } catch (err) {
        setAiError(
          `${
            err instanceof Error ? err.message : 'AI analysis unavailable.'
          } You can retry or click "Submit Without AI Triage" to register your complaint immediately.`
        );
        setSubmitting(false);
        return;
      }
    }

    const now = new Date().toISOString();
    const trackingId = generateTrackingId(existingComplaints);

    // Never override a user-selected department based on demo data or AI
    const assignedDepartment: Department =
      userDepartment || finalAnalysis?.department || 'Roads & Infrastructure';

    const realIds = new Set(realExistingComplaints.map((c) => c.id));
    const aiRealDuplicate = finalAnalysis?.similarComplaints.find(
      (m) => m.isLikelyDuplicate && realIds.has(m.id)
    )?.id;

    const topDuplicate =
      aiRealDuplicate ?? instantSimilar.find((m) => m.isLikelyDuplicate)?.complaint.id;

    const matchedCluster = instantSimilar[0]?.complaint.linkedClusterId;

    const newComplaint: Complaint = {
      id: trackingId,
      dataSource: 'real',
      title: title.trim(),
      description: description.trim(),
      location: exactLocation,
      ward: resolvedWard,
      incidentDate,
      createdAt: now,
      updatedAt: now,
      department: assignedDepartment,
      userSelectedDepartment: Boolean(userDepartment),
      subCategory: finalAnalysis?.subCategory || 'General Service Issue',
      priority: finalAnalysis?.priority || 'Medium',
      status: 'Pending',
      slaHours: finalAnalysis?.slaHours || 48,
      duplicateOfId: topDuplicate,
      linkedClusterId: matchedCluster,
      reporter: {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        consentToAnonymizedAnalysis: consent,
      },
      aiAnalysis: finalAnalysis,
      timeline: [
        {
          id: `t-${trackingId}-1`,
          timestamp: now,
          status: 'Registered',
          actor: 'Citizen Portal',
          note: `Real complaint submitted at "${exactLocation}" (Ward: ${resolvedWard}) with tracking ID ${trackingId}.`,
        },
        ...(finalAnalysis
          ? [
              {
                id: `t-${trackingId}-2`,
                timestamp: now,
                status: 'AI Analyzed' as const,
                actor: 'GrievanceIQ AI Triage',
                note: `AI advisory triage completed (${finalAnalysis.priority} Priority). Assigned department: ${assignedDepartment}. ${
                  topDuplicate
                    ? `Matched similar real complaint ${topDuplicate}.`
                    : 'No duplicate real complaint detected.'
                }`,
              },
            ]
          : []),
      ],
    };

    onComplaintCreated(newComplaint);
    setCreatedComplaint(newComplaint);
    setSubmitting(false);
  };

  const handleResetForm = () => {
    setTitle('');
    setDescription('');
    setLocation('');
    setWard('');
    setUserDepartment('');
    setFullName('');
    setEmail('');
    setPhone('');
    setFormErrors({});
    setAiPreview(null);
    setAiError(null);
    setCreatedComplaint(null);
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (createdComplaint) {
    return (
      <div className="max-w-3xl space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h1 className="text-xl font-bold text-[#0B1F3A]">
                Complaint Registered Successfully
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Save your unique tracking ID below to monitor departmental progress and resolution
                updates.
              </p>
            </div>
          </div>

          <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Unique Tracking ID</span>
                <span aria-hidden="true">·</span>
                <DataSourceText source={createdComplaint.dataSource} />
              </div>
              <p className="text-2xl font-bold font-mono text-[#0B1F3A] mt-0.5">
                {createdComplaint.id}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Location: <strong className="text-[#0B1F3A]">{createdComplaint.location}</strong> ·
                Ward: <WardText ward={createdComplaint.ward} />
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                Department: <strong className="text-[#0B1F3A]">{createdComplaint.department}</strong>{' '}
                · Status: <strong className="text-red-700">{createdComplaint.status}</strong> · SLA:{' '}
                <span className="font-mono tabular-nums">{createdComplaint.slaHours}h</span>
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCopyId(createdComplaint.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md min-h-[40px] whitespace-nowrap"
              >
                {copiedId ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    Copy ID
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => onTrackById(createdComplaint.id)}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] rounded-md min-h-[40px] whitespace-nowrap"
              >
                Track Status Now
              </button>
            </div>
          </div>

          {createdComplaint.aiAnalysis ? (
            <div className="space-y-4 pt-4 border-t border-slate-200">
              <AIDemoNotice
                disclaimer={createdComplaint.aiAnalysis.aiDisclaimer}
                modelUsed={createdComplaint.aiAnalysis.modelUsed}
                timestamp={createdComplaint.aiAnalysis.analyzedAt}
                dataSource="real"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <p className="text-slate-500">Auto-Assigned Department</p>
                  <p className="font-semibold text-[#0B1F3A] mt-0.5">
                    {createdComplaint.aiAnalysis.department}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Sub-Category</p>
                  <p className="font-semibold text-[#0B1F3A] mt-0.5">
                    {createdComplaint.aiAnalysis.subCategory}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Assessed Priority</p>
                  <div className="mt-0.5">
                    <PriorityText priority={createdComplaint.aiAnalysis.priority} />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">Root Cause Hypothesis</p>
                <p className="text-sm font-semibold text-[#0B1F3A]">
                  {createdComplaint.aiAnalysis.rootCause.title}
                </p>
                <p className="text-sm text-slate-700">
                  {createdComplaint.aiAnalysis.rootCause.explanation}
                </p>
              </div>

              {createdComplaint.aiAnalysis.preventiveSolutions.length > 0 ? (
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500">
                    Recommended Preventive Actions
                  </p>
                  <ul className="space-y-2 text-xs text-slate-700">
                    {createdComplaint.aiAnalysis.preventiveSolutions.map((sol, idx) => (
                      <li key={idx} className="p-3 bg-[#F8FAFC] border border-slate-200 rounded-md">
                        <p className="font-semibold text-[#0B1F3A]">
                          {sol.title}{' '}
                          <span className="font-normal text-slate-500">
                            · {sol.actionType} ({sol.timeframe})
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-600">{sol.description}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleResetForm}
              className="px-4 py-2 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md min-h-[40px]"
            >
              Register Another Complaint
            </button>
            <button
              type="button"
              onClick={() => onInspectComplaint(createdComplaint)}
              className="text-sm font-medium text-[#1D4ED8] hover:underline"
            >
              Open Full Admin Record
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A] tracking-tight">
            Register a Service Complaint
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Submit a public service issue. GrievanceIQ automatically categorizes your complaint,
            detects similar reports, and flags systemic root causes.
          </p>
        </div>
      </div>

      {/* Quick-Fill Test Presets */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#0B1F3A] whitespace-nowrap">
          Quick-fill realistic test cases:
        </span>
        <div className="flex flex-wrap gap-2">
          {QUICK_TEST_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => applyTemplate(tpl)}
              className="px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-[#F8FAFC] border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Registration Form */}
        <form
          onSubmit={(e) => handleSubmit(e, false)}
          noValidate
          className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-6"
        >
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-[#0B1F3A]">01. Complaint Details</h2>

            <div>
              <label htmlFor="reg-title" className="block text-xs font-semibold text-[#0B1F3A] mb-1.5">
                Complaint Subject <span className="text-red-700">*</span>
              </label>
              <input
                id="reg-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-invalid={Boolean(formErrors.title)}
                aria-describedby={formErrors.title ? 'reg-title-err' : undefined}
                placeholder="e.g., Discolored tap water and low pressure on Maple Avenue"
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A] placeholder:text-slate-400"
              />
              {formErrors.title ? (
                <p id="reg-title-err" role="alert" className="text-xs text-red-700 mt-1">
                  {formErrors.title}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="reg-description"
                className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
              >
                Detailed Description <span className="text-red-700">*</span>
              </label>
              <textarea
                id="reg-description"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                aria-invalid={Boolean(formErrors.description)}
                aria-describedby={formErrors.description ? 'reg-desc-err' : 'reg-desc-help'}
                placeholder="Describe when the issue occurs, how often it repeats, and how it affects residents or service delivery..."
                className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A] placeholder:text-slate-400"
              />
              {formErrors.description ? (
                <p id="reg-desc-err" role="alert" className="text-xs text-red-700 mt-1">
                  {formErrors.description}
                </p>
              ) : (
                <p id="reg-desc-help" className="text-xs text-slate-500 mt-1">
                  Include frequency or time-of-day details to help AI identify root causes.
                </p>
              )}

              {piiInDescription.length > 0 ? (
                <div
                  role="status"
                  className="mt-2 flex items-start gap-2 p-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Personal information detected in description ({piiInDescription.join(', ')}).
                    GrievanceIQ will automatically redact it before AI processing.
                  </span>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-location"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Street Address / Service Location <span className="text-red-700">*</span>
                </label>
                <input
                  id="reg-location"
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  aria-invalid={Boolean(formErrors.location)}
                  aria-describedby={formErrors.location ? 'reg-loc-err' : undefined}
                  placeholder="e.g., 428 Maple Avenue"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A]"
                />
                {formErrors.location ? (
                  <p id="reg-loc-err" role="alert" className="text-xs text-red-700 mt-1">
                    {formErrors.location}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="reg-ward"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Ward / Service Zone (Optional)
                </label>
                <input
                  id="reg-ward"
                  type="text"
                  value={ward}
                  onChange={(e) => setWard(e.target.value)}
                  placeholder="Enter verified ward or leave blank (Unverified)"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md bg-white text-[#0B1F3A] placeholder:text-slate-400"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Left blank? Saved as <strong className="text-[#0B1F3A]">Unverified</strong> — never
                  guessed or mapped to demo wards.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="reg-date"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Incident Date
                </label>
                <input
                  id="reg-date"
                  type="date"
                  value={incidentDate}
                  onChange={(e) => setIncidentDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border border-slate-300 rounded-md text-[#0B1F3A]"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-dept"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Department (Optional — AI Auto-Categorizes)
                </label>
                <select
                  id="reg-dept"
                  value={userDepartment}
                  onChange={(e) => setUserDepartment(e.target.value as '' | Department)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-md bg-white text-[#0B1F3A]"
                >
                  <option value="">Let GrievanceIQ AI Auto-Assign</option>
                  {DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="pt-6 border-t border-slate-200 space-y-4">
            <h2 className="text-base font-semibold text-[#0B1F3A]">
              02. Reporter Contact (Protected PII)
            </h2>
            <PrivacyProtectionBanner compact />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Full Name <span className="text-red-700">*</span>
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  aria-invalid={Boolean(formErrors.fullName)}
                  aria-describedby={formErrors.fullName ? 'reg-name-err' : undefined}
                  placeholder="Full name"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A]"
                />
                {formErrors.fullName ? (
                  <p id="reg-name-err" role="alert" className="text-xs text-red-700 mt-1">
                    {formErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Email Address <span className="text-red-700">*</span>
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={Boolean(formErrors.email)}
                  aria-describedby={formErrors.email ? 'reg-email-err' : undefined}
                  placeholder="name@example.org"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A]"
                />
                {formErrors.email ? (
                  <p id="reg-email-err" role="alert" className="text-xs text-red-700 mt-1">
                    {formErrors.email}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="reg-phone"
                  className="block text-xs font-semibold text-[#0B1F3A] mb-1.5"
                >
                  Phone Number <span className="text-red-700">*</span>
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  aria-invalid={Boolean(formErrors.phone)}
                  aria-describedby={formErrors.phone ? 'reg-phone-err' : undefined}
                  placeholder="(555) 000-0000"
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-md text-[#0B1F3A]"
                />
                {formErrors.phone ? (
                  <p id="reg-phone-err" role="alert" className="text-xs text-red-700 mt-1">
                    {formErrors.phone}
                  </p>
                ) : null}
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0B1F3A]"
              />
              <span>
                I consent to anonymized root-cause pattern analysis of my complaint text (with my
                name, email, and phone stripped before AI processing).
              </span>
            </label>
          </div>

          {aiError ? (
            <div
              role="alert"
              className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-red-800 space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{aiError}</span>
              </div>
              <button
                type="button"
                onClick={(e) => handleSubmit(e, true)}
                className="px-3 py-1.5 text-xs font-medium text-[#0B1F3A] bg-white border border-red-300 hover:bg-red-50 rounded-md"
              >
                Submit Without AI Triage
              </button>
            </div>
          ) : null}

          <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRunPreview}
              disabled={aiLoading || submitting}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap min-h-[42px]"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Running AI Triage...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  Preview AI Analysis
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={submitting || aiLoading}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#163A66] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap min-h-[42px]"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Analyzing &amp; Registering...
                </>
              ) : (
                'Submit & Run AI Analysis'
              )}
            </button>
          </div>
        </form>

        {/* Right Intelligence Sidebar: Instant Similar Complaints + AI Triage Preview */}
        <div className="xl:col-span-5 space-y-6">
          {/* Real-time Duplicate & Pattern Check */}
          <section
            aria-labelledby="instant-similar-heading"
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
          >
            <div>
              <h2 id="instant-similar-heading" className="text-sm font-semibold text-[#0B1F3A]">
                Real-Time Similar &amp; Duplicate Detection
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Compares your draft strictly against other Real Complaints (Demo Data is excluded).
              </p>
            </div>

            {instantSimilar.length === 0 ? (
              <p className="text-xs text-slate-500 bg-[#F8FAFC] border border-slate-200 rounded-md p-3.5">
                {realExistingComplaints.length === 0
                  ? 'No prior Real Complaints recorded yet. Your exact location and details will be stored independently of Demo Data.'
                  : 'No matching Real Complaints found yet. Enter a subject and description to check for duplicates among real submissions.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                {instantSimilar.map((match) => (
                  <div key={match.complaint.id} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onInspectComplaint(match.complaint)}
                        className="font-mono font-semibold text-[#1D4ED8] hover:underline"
                      >
                        {match.complaint.id}
                      </button>
                      <span className="font-mono tabular-nums font-semibold text-[#0B1F3A]">
                        {match.similarityPercent}% similar
                        {match.isLikelyDuplicate ? ' · Likely Duplicate' : ''}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[#0B1F3A]">{match.complaint.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {match.complaint.department} · {match.complaint.status} ·{' '}
                      {match.complaint.ward}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Preview Results */}
          {aiPreview ? (
            <section
              aria-labelledby="ai-preview-heading"
              className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
            >
              <h2 id="ai-preview-heading" className="text-sm font-semibold text-[#0B1F3A]">
                AI Triage &amp; Root Cause Preview
              </h2>
              <AIDemoNotice
                disclaimer={aiPreview.aiDisclaimer}
                modelUsed={aiPreview.modelUsed}
                timestamp={aiPreview.analyzedAt}
                dataSource="real"
              />

              <dl className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div>
                  <dt className="text-slate-500">Auto-Categorized Dept</dt>
                  <dd className="font-semibold text-[#0B1F3A] mt-0.5">{aiPreview.department}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Sub-Category</dt>
                  <dd className="font-semibold text-[#0B1F3A] mt-0.5">{aiPreview.subCategory}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Priority &amp; Sentiment</dt>
                  <dd className="mt-0.5">
                    <PriorityText priority={aiPreview.priority} /> ·{' '}
                    <span className="text-slate-700">{aiPreview.sentiment}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Recommended SLA</dt>
                  <dd className="font-mono tabular-nums font-semibold text-[#0B1F3A] mt-0.5">
                    {aiPreview.slaHours} hours
                  </dd>
                </div>
              </dl>

              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">Probable Root Cause</p>
                <p className="text-sm font-semibold text-[#0B1F3A]">{aiPreview.rootCause.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {aiPreview.rootCause.explanation}
                </p>
              </div>

              {aiPreview.preventiveSolutions.length > 0 ? (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-semibold text-slate-500">Preventive Measures</p>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {aiPreview.preventiveSolutions.map((sol, idx) => (
                      <li key={idx}>
                        <strong className="text-[#0B1F3A]">{sol.title}:</strong> {sol.expectedImpact}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
