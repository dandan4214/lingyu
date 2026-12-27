'use client';

import { useEffect } from 'react';
import {
  UMAMI_DATA_DOMAINS,
  UMAMI_SCRIPT_URL,
  canTrackAnalytics,
  resolveUmamiWebsiteId,
} from '@/lib/analytics';

const SCRIPT_MARKER_ATTR = 'data-lingyu-umami';

/**
 * 仅在公网双域名（lingyu.dandantv.site / lingyu-pi.vercel.app）且非桌面端环境注入 Umami 无 Cookie 脚本。
 * 本地开发（localhost / 127.0.0.1 / [::1]）与 Electron 桌面端绝不加载脚本、零外发统计请求。
 */
export function UmamiAnalytics() {
  useEffect(() => {
    const websiteId = resolveUmamiWebsiteId(process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID);
    if (!websiteId || !canTrackAnalytics(undefined, websiteId)) return;
    if (document.querySelector(`script[${SCRIPT_MARKER_ATTR}="1"]`)) return;

    const script = document.createElement('script');
    script.defer = true;
    script.src = UMAMI_SCRIPT_URL;
    script.setAttribute('data-website-id', websiteId);
    script.setAttribute('data-domains', UMAMI_DATA_DOMAINS);
    script.setAttribute(SCRIPT_MARKER_ATTR, '1');
    document.head.appendChild(script);
  }, []);

  return null;
}
