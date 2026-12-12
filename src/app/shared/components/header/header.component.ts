import { Component, ElementRef, HostListener, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { SharedService } from '../../services/shared.service';
import { AppStoreService } from '../../services/app-store.service';
import { CustomerAuthService } from '../../services/customer-auth.service';
import { CartService } from '../../services/cart.service';
import { Subscription } from 'rxjs';

export interface DynSubLink { id: number; name: string; image: string; }
export interface DynSection  { id: number; name: string; image: string; children: DynSubLink[]; }
export interface DynNavItem  { id: number; label: string; image: string; sections: DynSection[]; }

@Component({
    selector: 'app-header',
    standalone: false,
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss'
})
export class HeaderComponent implements OnInit, OnDestroy {

    @ViewChild('searchInput') searchInputRef: ElementRef<HTMLInputElement>;
    @ViewChild('mobileMenu') private mobileMenu?: ElementRef<HTMLDialogElement>;

    searchTxt = '';
    searchOpen = false;

    cartDropOpen    = false;
    accountDropOpen = false;
    drawerOpen      = false;
    openMenuLabel = '';
    readonly menuItems = [
        { label: 'Home', url: '/' },
        { label: 'About', children: [
            { label: 'Our Story', url: '/about-us' },
            { label: "Brand's History", url: '/brand-history' },
        ] },
        { label: 'Shop', url: '/shop' },
        { label: 'FAQ', url: '/faqs' },
        { label: 'Policies', children: [
            { label: 'All Policies', url: '/policies' },
            { label: 'Shipping Policy', url: '/shipping-policy' },
            { label: 'Return & Refund', url: '/return-refund' },
            { label: 'Privacy Policy', url: '/privacy-policy' },
            { label: 'Terms & Conditions', url: '/terms-conditions' },
        ] },
        { label: 'Contact Us', url: '/contact-us' },
    ];
    private drawerPreviousOverflow?: string;

    dynNavItems: DynNavItem[] = [];
    activeMenuId: number | null = null;
    activeSection: DynSection | null = null;

    private menuOpen = false;
    private closeTimer: any;
    private catSub: Subscription;

    constructor(
        public sharedService: SharedService,
        private appStore: AppStoreService,
        public authService: CustomerAuthService,
        public cartService: CartService,
        private router: Router
    ) {}

    ngOnInit(): void {
        if (this.appStore.categories.length > 0) {
            this.dynNavItems = this.buildNavItems(this.appStore.categories);
        }
        this.catSub = this.appStore.categories$.subscribe(cats => {
            if (cats.length > 0) this.dynNavItems = this.buildNavItems(cats);
        });
    }

    ngOnDestroy(): void {
        this.onDrawerClosed();
        if (this.catSub) this.catSub.unsubscribe();
        clearTimeout(this.closeTimer);
    }

    buildNavItems(flat: any[]): DynNavItem[] {
        const roots = flat
            .filter(c => !c.parentId)
            .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));

        return roots.map(root => {
            const level1 = flat
                .filter(c => c.parentId === root.id)
                .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));

            const sections: DynSection[] = level1.map(sec => {
                const level2 = flat
                    .filter(c => c.parentId === sec.id)
                    .sort((a, b) => (a.sortOrder - b.sortOrder) || a.name.localeCompare(b.name));
                return {
                    id: sec.id,
                    name: sec.name,
                    image: sec.image || '',
                    children: level2.map(l => ({ id: l.id, name: l.name, image: l.image || '' }))
                };
            });

            return { id: root.id, label: root.name, image: root.image || '', sections };
        });
    }

    get activeNavItem(): DynNavItem | null {
        return this.dynNavItems.find(n => n.id === this.activeMenuId) || null;
    }

    openMenu(id: number) {
        clearTimeout(this.closeTimer);
        this.menuOpen = true;
        this.activeMenuId = id;
        const item = this.dynNavItems.find(n => n.id === id);
        this.activeSection = item?.sections?.[0] || null;
    }

    keepMenu() {
        clearTimeout(this.closeTimer);
        this.menuOpen = true;
    }

    scheduleClose() {
        this.menuOpen = false;
        this.closeTimer = setTimeout(() => {
            if (!this.menuOpen) {
                this.activeMenuId = null;
                this.activeSection = null;
            }
        }, 100);
    }

    setSection(sec: DynSection) { this.activeSection = sec; }

    toggleSearch() {
        this.searchOpen = !this.searchOpen;
        if (this.searchOpen) {
            setTimeout(() => this.searchInputRef?.nativeElement?.focus(), 50);
        }
    }

    onSearchBlur() {
        if (!this.searchTxt.trim()) {
            setTimeout(() => { this.searchOpen = false; }, 150);
        }
    }

    onSearch() {
        if (this.searchTxt.trim()) {
            this.router.navigate(['/shop'], { queryParams: { search: this.searchTxt.trim() } });
            this.searchOpen = false;
        }
    }

    toggleCartDrop(e: Event) {
        e.stopPropagation();
        this.cartDropOpen = !this.cartDropOpen;
        if (this.cartDropOpen) this.accountDropOpen = false;
    }

    goToCart() {
        this.cartDropOpen = false;
        this.router.navigate(['/shop']);
    }

    goToCheckout() {
        this.cartDropOpen = false;
        this.router.navigate(['/checkout']);
    }

    toggleAccountDrop(e: Event) {
        e.stopPropagation();
        this.accountDropOpen = !this.accountDropOpen;
        if (this.accountDropOpen) this.cartDropOpen = false;
    }

    closeAccountDrop() { this.accountDropOpen = false; }

    signOut() {
        this.authService.logout();
        this.accountDropOpen = false;
    }

    openDrawer() {
        const dialog = this.mobileMenu?.nativeElement;
        if (!dialog || dialog.open) return;
        this.searchOpen = false;
        this.cartDropOpen = false;
        this.openMenuLabel = '';
        dialog.showModal();
        this.drawerOpen = true;
        this.drawerPreviousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
    }

    closeDrawer() {
        this.mobileMenu?.nativeElement.close();
        this.onDrawerClosed();
    }

    toggleMenu(label: string, event: Event) {
        event.stopPropagation();
        this.openMenuLabel = this.openMenuLabel === label ? '' : label;
        this.cartDropOpen = false;
    }

    followMenuLink() {
        this.openMenuLabel = '';
        if (this.drawerOpen) this.closeDrawer();
    }

    onDrawerClosed() {
        if (this.drawerOpen) this.openMenuLabel = '';
        this.drawerOpen = false;
        if (this.drawerPreviousOverflow === undefined) return;
        document.body.style.overflow = this.drawerPreviousOverflow;
        this.drawerPreviousOverflow = undefined;
    }

    @HostListener('window:resize')
    closeDrawerOnDesktop() {
        if (this.drawerOpen && window.innerWidth > 900) this.closeDrawer();
    }

    @HostListener('document:click')
    onDocClick() {
        this.accountDropOpen = false;
        this.cartDropOpen = false;
        if (!this.drawerOpen) this.openMenuLabel = '';
    }

    @HostListener('document:keydown.escape')
    onEscape() {
        this.accountDropOpen = false;
        this.cartDropOpen = false;
        this.searchOpen = false;
        this.openMenuLabel = '';
        this.closeDrawer();
        this.activeMenuId = null;
        this.activeSection = null;
    }
}
