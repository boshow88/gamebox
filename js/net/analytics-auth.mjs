const sdk = 'https://www.gstatic.com/firebasejs/10.14.1';
let pending;

export function getAnalyticsAuth() {
    return pending ||= (async () => {
        if (!window.FIREBASE_CONFIG) {
            await new Promise((resolve, reject) => {
                const config = document.createElement('script');
                config.src = new URL('../firebase-config.js', import.meta.url);
                config.onload = resolve;
                config.onerror = reject;
                document.head.append(config);
            });
        }
        const [{ initializeApp }, { getAuth }] = await Promise.all([
            import(sdk + '/firebase-app.js'), import(sdk + '/firebase-auth.js')
        ]);
        const auth = getAuth(initializeApp(window.FIREBASE_CONFIG));
        await auth.authStateReady();
        return auth;
    })().catch(error => {
        pending = null;
        throw error;
    });
}

// Temporary, for tabs opened before December 28, 2026 only: see that file.
if (window.GameBoxAnalytics && !window.GameBoxAnalytics.playing) import('./renew-old-tabs.mjs').catch(() => {});
