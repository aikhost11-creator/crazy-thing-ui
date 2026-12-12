import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, endWith, ignoreElements, switchMap } from 'rxjs';
import { CatalogProduct, ProductService } from '../../shared/services/product.service';
import { AppStoreService } from '../../shared/services/app-store.service';
import { SharedService } from '../../shared/services/shared.service';

@Component({
    selector: 'app-shop',
    standalone: false,
    templateUrl: './shop.component.html',
    styleUrl: './shop.component.scss'
})
export class ShopComponent implements OnInit, OnDestroy {

    products: CatalogProduct[] = [];
    totalCount = 0;
    isLoading = false;
    isInitialLoad = true;
    hasMore = true;

    readonly LIMIT = 20;
    offset = 0;

    // ── Filters ───────────────────────────────────────────────────────────────
    selectedCategoryId: number | null = null;
    search = '';
    selectedSort = 'newest';
    newIn = false;
    minPrice: number | null = null;
    maxPrice: number | null = null;
    tempMin: number | null = null;
    tempMax: number | null = null;

    // ── UI state ──────────────────────────────────────────────────────────────
    openDropdown: string | null = null;   // desktop dropdown
    showMobileFilter = false;             // mobile filter panel
    showMobileSort = false;               // mobile sort dropdown

    // ── Meta ──────────────────────────────────────────────────────────────────
    pageTitle = 'All Products';
    allCategories: any[] = [];

    sortOptions = [
        { value: 'newest',     label: 'Most Relevant' },
        { value: 'popular',    label: 'Most Popular' },
        { value: 'price_asc',  label: 'Price: Low – High' },
        { value: 'price_desc', label: 'Price: High – Low' },
        { value: 'rating',     label: 'Top Rated' },
    ];

    private routeSub!: Subscription;
    private categorySub?: Subscription;
    private productsRequest?: Subscription;

    constructor(
        private productService: ProductService,
        private route: ActivatedRoute,
        private router: Router,
        public appStore: AppStoreService,
        public sharedService: SharedService
    ) {}

    ngOnInit(): void {
        if (this.appStore.categories.length) this.allCategories = [...this.appStore.categories];
        this.categorySub = this.appStore.categories$.subscribe(c => {
            if (c.length) this.allCategories = [...c];
            this.setPageTitle();
        });

        // Sync from URL
        this.routeSub = this.route.queryParams.subscribe(p => {
            this.selectedCategoryId = p['categoryId'] ? +p['categoryId'] : null;
            this.search             = p['search']?.trim() || '';
            this.selectedSort       = p['sort']       || 'newest';
            this.newIn              = p['newIn']       === 'true';
            this.minPrice           = p['minPrice']   ? +p['minPrice']   : null;
            this.maxPrice           = p['maxPrice']   ? +p['maxPrice']   : null;
            this.tempMin = this.minPrice;
            this.tempMax = this.maxPrice;
            this.setPageTitle();
            this.resetAndLoad();
        });
    }

    ngOnDestroy(): void {
        this.routeSub?.unsubscribe();
        this.categorySub?.unsubscribe();
        this.productsRequest?.unsubscribe();
    }

    // ── Close dropdowns on outside click ─────────────────────────────────────
    @HostListener('document:click')
    onDocClick() {
        this.openDropdown = null;
        this.showMobileSort = false;
    }

    // ── Dropdown toggle ───────────────────────────────────────────────────────
    toggleDd(name: string, e: Event) {
        e.stopPropagation();
        this.openDropdown = this.openDropdown === name ? null : name;
    }

    stopProp(e: Event) { e.stopPropagation(); }

    // ── Apply filters → URL ───────────────────────────────────────────────────
    applyFilters() {
        const qp: any = {};
        if (this.search)            qp['search']     = this.search;
        if (this.selectedCategoryId) qp['categoryId'] = this.selectedCategoryId;
        if (this.selectedSort !== 'newest') qp['sort'] = this.selectedSort;
        if (this.newIn)              qp['newIn']      = 'true';
        if (this.minPrice)           qp['minPrice']   = this.minPrice;
        if (this.maxPrice)           qp['maxPrice']   = this.maxPrice;
        this.router.navigate(['/shop'], { queryParams: qp });
        this.openDropdown = null;
        this.showMobileFilter = false;
    }

    selectCategory(id: number | null) {
        this.selectedCategoryId = id;
        this.applyFilters();
    }

    selectSort(val: string) {
        this.selectedSort = val;
        this.showMobileSort = false;
        this.applyFilters();
    }

    toggleNewIn() {
        this.newIn = !this.newIn;
        this.applyFilters();
    }

    applyPrice() {
        this.minPrice = this.tempMin || null;
        this.maxPrice = this.tempMax || null;
        this.applyFilters();
    }

    clearPrice() {
        this.tempMin = null; this.tempMax = null;
        this.minPrice = null; this.maxPrice = null;
        this.applyFilters();
    }

    clearAllFilters() {
        this.selectedCategoryId = null;
        this.search = '';
        this.selectedSort = 'newest';
        this.newIn = false;
        this.minPrice = null; this.maxPrice = null;
        this.tempMin = null; this.tempMax = null;
        this.router.navigate(['/shop']);
        this.showMobileFilter = false;
    }

    // ── Mobile filter panel ───────────────────────────────────────────────────
    openMobileFilter(e: Event) { e.stopPropagation(); this.showMobileFilter = true; }
    closeMobileFilter() { this.showMobileFilter = false; }

    openMobileSort(e: Event) { e.stopPropagation(); this.showMobileSort = !this.showMobileSort; }

    // ── Helpers ───────────────────────────────────────────────────────────────
    get hasActiveFilters(): boolean {
        return !!(this.search || this.selectedCategoryId || this.minPrice || this.maxPrice || this.newIn);
    }

    get activeFilterCount(): number {
        let n = 0;
        if (this.selectedCategoryId) n++;
        if (this.search) n++;
        if (this.minPrice || this.maxPrice) n++;
        if (this.newIn) n++;
        return n;
    }

    get activeSortLabel(): string {
        return this.sortOptions.find(s => s.value === this.selectedSort)?.label || 'Sort';
    }

    getCategoryName(id: number | null): string {
        return this.allCategories.find(c => c.id === id)?.name || '';
    }

    setPageTitle() {
        if (this.search) {
            this.pageTitle = 'Search results for "' + this.search + '"';
        } else if (this.selectedCategoryId) {
            this.pageTitle = this.getCategoryName(this.selectedCategoryId) || 'Products';
        } else {
            this.pageTitle = 'All Products';
        }
    }

    // ── Load products ─────────────────────────────────────────────────────────
    resetAndLoad() {
        this.productsRequest?.unsubscribe();
        this.isLoading = false;
        this.products = [];
        this.totalCount = 0;
        this.offset = 0;
        this.hasMore = true;
        this.isInitialLoad = true;
        this.loadMore();
    }

    loadMore() {
        if (this.isLoading || !this.hasMore) return;
        this.isLoading = true;

        const params: any = { limit: this.LIMIT, offset: this.offset, sort: this.selectedSort };
        if (this.search)             params.search     = this.search;
        if (this.selectedCategoryId) params.categoryId = this.selectedCategoryId;
        if (this.minPrice)           params.minPrice   = this.minPrice;
        if (this.maxPrice)           params.maxPrice   = this.maxPrice;

        this.productsRequest = this.productService.getProducts(params).pipe(
            switchMap(res => {
                const items: CatalogProduct[] = (res.data ?? []).map(product => this.productService.toCatalogProduct(product));
                const totalCount: number = res.totalCount ?? 0;
                return this.productService.loadCardDetails(items).pipe(ignoreElements(), endWith({ items, totalCount }));
            }),
        ).subscribe(
            ({ items, totalCount }) => {
                this.products = [...this.products, ...items];
                this.totalCount = totalCount;
                this.offset += items.length;
                this.hasMore = items.length > 0 && this.products.length < this.totalCount;
                this.isLoading = false;
                this.isInitialLoad = false;
            },
            () => { this.isLoading = false; this.isInitialLoad = false; }
        );
    }

    @HostListener('window:scroll')
    onScroll() {
        // Infinite scroll disabled — using Load More button instead
    }

    readonly skeletonArr = Array(6).fill(0);
}
