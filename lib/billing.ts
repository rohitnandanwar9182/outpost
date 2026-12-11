import { clerkClient } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { FREE_MONTHLY_PROMPTS } from "@/lib/plan-limits";

// Paid prompt allowances come from Clerk plan features (checked highest first).
const PROMPT_FEATURES = [
  { feature: "agent_prompts_2000", perSeat: 2000 },
  { feature: "agent_prompts_500", perSeat: 500 },
];

// Everything is scoped to an "owner": a Clerk org id for org workspaces, or a Clerk user id for
// personal ones. Clerk prefixes its ids, so they can't collide.
export const workspaceOwnerSelect = { clerkOrgId: true, creator: { select: { clerkId: true } } } as const;

export function workspaceOwnerId(workspace: { clerkOrgId: string | null; creator: { clerkId: string } }) {
  return workspace.clerkOrgId ?? workspace.creator.clerkId;
}

export async function getWorkspaceOwnerId(workspaceId: string) {
  const workspace = await prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: workspaceOwnerSelect });
  return workspaceOwnerId(workspace);
}

// The owner's plan features, looked up from Clerk on the server. This works for any owner, not
// just the org selected in the viewer's switcher, and even for signed-out viewers (shared links).
export async function getEntitlements(ownerId: string) {
  const clerk = await clerkClient();
  const isOrg = ownerId.startsWith("org_");
  const subscription = isOrg
    ? await clerk.billing.getOrganizationBillingSubscription(ownerId)
    : await clerk.billing.getUserBillingSubscription(ownerId);
  // Keep access while Clerk retries a failed payment. Do not convert a Billing API outage into a
  // free-plan downgrade; let the request surface the upstream error instead.
  const paidItems = subscription.subscriptionItems.flatMap((item) => {
    if (
      (item.status === "active" || item.status === "past_due") &&
      item.plan !== null &&
      !item.plan.isDefault
    ) {
      return [{ ...item, plan: item.plan }];
    }
    return [];
  });
  const features = new Set(paidItems.flatMap((item) => item.plan.features.map((feature) => feature.slug)));
  const paid = PROMPT_FEATURES.find(({ feature }) =>
    paidItems.some((item) => item.plan.features.some((planFeature) => planFeature.slug === feature))
  );
  let promptLimit = FREE_MONTHLY_PROMPTS;
  if (paid) {
    const promptPlan = paidItems.find((item) => item.plan.features.some((feature) => feature.slug === paid.feature));
    const seats = isOrg
      ? promptPlan?.seats?.quantity ??
        (await clerk.organizations.getOrganization({ organizationId: ownerId, includeMembersCount: true }))
          .membersCount ??
        1
      : 1;
    promptLimit = paid.perSeat * seats;
  }

  return {
    isPaid: paidItems.length > 0,
    promptLimit,
    unlimitedWorkspaces: features.has("unlimited_workspaces"),
    publicSharing: features.has("public_sharing"),
    pdfExport: features.has("pdf_export"),
  };
}

function startOfMonthUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

// This month's prompts against the owner's allowance.
export async function getPromptUsage(ownerId: string) {
  const [{ promptLimit, isPaid }, used] = await Promise.all([
    getEntitlements(ownerId),
    prisma.agentPrompt.count({ where: { ownerId, createdAt: { gte: startOfMonthUtc() } } }),
  ]);
  return { used, limit: promptLimit, isPaid };
}

export async function recordPrompt(ownerId: string, userId: string, workspaceId: string) {
  await prisma.agentPrompt.create({ data: { ownerId, userId, workspaceId } });
}
