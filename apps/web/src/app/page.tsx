import type { HomeDto, PublicBannerDto } from '@bossone/shared';
import { cookies } from 'next/headers';
import { PublishedBanners } from '@/components/published-content';
import { HomeSwitch } from '@/components/views/home-switch';
import { HomeView } from '@/components/views/home-view';
import { LoadError } from '@/components/views/page-states';
import { serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

/** Supabase keeps the sign-in in a cookie named sb-<project>-auth-token (sometimes split into .0, .1). */
async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
}

export default async function HomePage() {
  const hasSession = await hasSessionCookie();
  let data: HomeDto;
  try {
    data = await serverGet<HomeDto>('/catalogue/home');
  } catch (e) {
    return <LoadError message={(e as Error).message} />;
  }
  // Banners the Owner approved and published. Optional: the home page works without them.
  const banners = await serverGet<PublicBannerDto[]>('/catalogue/banners').catch(() => []);
  return (
    <>
      {/* Published campaign banners are integrated into the guest hero. Signed-in
          workspaces keep the existing compact banner placement. */}
      {hasSession && <PublishedBanners banners={banners} />}
      <HomeSwitch hasSession={hasSession}>
        <HomeView data={data} showHero={hasSession} guestBanners={hasSession ? [] : banners} />
      </HomeSwitch>
    </>
  );
}
