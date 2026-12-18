import { Injectable } from '@angular/core';

interface PixelQueue {
    (...args: unknown[]): void;
    callMethod?: (...args: unknown[]) => void;
    queue: unknown[][];
    push?: PixelQueue;
    loaded?: boolean;
    version?: string;
}

declare global {
    interface Window {
        fbq?: PixelQueue;
        _fbq?: PixelQueue;
    }
}

@Injectable({ providedIn: 'root' })
export class MetaPixelService {
    private configLoaded = false;
    private pixelId = '';
    private pending: (() => void)[] = [];
    private purchases = new Set<string>();

    init(rawId: unknown) {
        if (this.configLoaded || typeof window === 'undefined') return;
        this.configLoaded = true;
        const id = String(rawId ?? '').trim();
        const queued = this.pending;
        this.pending = [];
        if (!/^\d{10,25}$/.test(id)) return;

        this.pixelId = id;
        this.loadScript();
        window.fbq?.('set', 'autoConfig', false, id);
        window.fbq?.('init', id);
        queued.forEach(send => send());
    }

    pageView() {
        this.track('PageView');
    }

    viewContent(data: { contentId: string | number; contentName: string; value: number; currency: string }) {
        this.track('ViewContent', this.productData(data));
    }

    addToCart(data: { contentId: string | number; contentName: string; value: number; currency: string }) {
        this.track('AddToCart', this.productData(data));
    }

    initiateCheckout(data: { value: number; currency: string; numItems: number }) {
        this.track('InitiateCheckout', { value: Number(data.value), currency: 'INR', num_items: data.numItems });
    }

    purchase(order: { id?: number; orderNumber?: string; total?: string | number; items?: unknown }) {
        if (!order.id || !order.orderNumber) return;
        const isConfirmation = () => window.location.hash.split('?')[0] === '#/order-success/' + order.id;
        if (!isConfirmation()) return;
        const value = Number(order.total);
        let items: unknown;
        try { items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items; }
        catch { return; }
        if (!Array.isArray(items) || !items.length || !Number.isFinite(value) || value <= 0) return;
        const orderId = order.orderNumber;
        this.whenConfigured(() => {
            if (!isConfirmation()) return;
            const legacyKey = 'px_purchase_' + orderId;
            const key = 'px_purchase_' + this.pixelId + '_' + orderId;
            if (this.purchases.has(key)) return;
            try { if (localStorage.getItem(key)) return; } catch {}
            try { if (sessionStorage.getItem(legacyKey)) return; } catch {}
            this.purchases.add(key);
            try { localStorage.setItem(key, '1'); } catch {}
            try { sessionStorage.setItem(legacyKey, '1'); } catch {}
            window.fbq?.('trackSingle', this.pixelId, 'Purchase', {
                order_id: orderId, value, currency: 'INR', content_type: 'product',
                content_ids: items.map(item => item.id ?? item.productId).filter(id => id != null).map(String),
                num_items: items.reduce((total, item) => total + (Number(item.quantity) || 1), 0),
            }, { eventID: 'purchase_' + orderId });
        });
    }

    private productData(data: { contentId: string | number; contentName: string; value: number }) {
        return {
            content_ids: [String(data.contentId)], content_name: data.contentName,
            content_type: 'product', value: Number(data.value), currency: 'INR',
        };
    }

    private track(name: string, data: object = {}) {
        this.whenConfigured(() => window.fbq?.('trackSingle', this.pixelId, name, data));
    }

    private whenConfigured(send: () => void) {
        if (!this.configLoaded) {
            if (this.pending.length < 50) this.pending.push(send);
        } else if (this.pixelId) {
            send();
        }
    }

    private loadScript() {
        if (window.fbq) return;
        const fbq: PixelQueue = (...args) => {
            if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
            else fbq.queue.push(args);
        };
        fbq.queue = [];
        fbq.push = fbq;
        fbq.loaded = true;
        fbq.version = '2.0';
        window.fbq = window._fbq = fbq;
        const script = document.createElement('script');
        script.async = true;
        script.src = 'https://connect.facebook.net/en_US/fbevents.js';
        document.head.appendChild(script);
    }
}

