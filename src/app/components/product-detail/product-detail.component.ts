import { Component, OnInit, OnDestroy, AfterViewInit, ViewChild, ElementRef, HostListener, isDevMode } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subscription, catchError, combineLatest, endWith, ignoreElements, map, of, switchMap } from 'rxjs';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CatalogProduct, ProductService } from '../../shared/services/product.service';
import { SharedService } from '../../shared/services/shared.service';
import { CartService } from '../../shared/services/cart.service';
import { QuickCheckoutService } from '../../shared/services/quick-checkout.service';
import { MetaPixelService } from '../../shared/services/meta-pixel.service';
import { SeoService } from '../../shared/services/seo.service';
import { FavouritesService } from '../../shared/services/favourites.service';
import { urlConstant } from '../../shared/constant/urlConst';

@Component({
    selector: 'app-product-detail',
    standalone: false,
    templateUrl: './product-detail.component.html',
    styleUrl: './product-detail.component.scss'
})
export class ProductDetailComponent implements OnInit, AfterViewInit, OnDestroy {

    @ViewChild('thumbsTrack') thumbsTrack!: ElementRef<HTMLElement>;
    @ViewChild('galleryTrack') set galleryTrackRef(ref: ElementRef<HTMLElement> | undefined) {
        this.galleryTrack = ref?.nativeElement;
        if (this.galleryTrack && this.activeImageIdx > 0) {
            requestAnimationFrame(() => this.scrollGalleryImage(this.activeImageIdx, 'instant'));
        }
    }
    @ViewChild('promoReelFull') promoReelFull!: ElementRef<HTMLVideoElement>;
    @ViewChild('buyBtnRef') buyBtnRef!: ElementRef<HTMLElement>;

    product: any = null;
    suggestedProducts: CatalogProduct[] = [];
    isLoading = true;
    notFound = false;

    // Sticky bar visibility
    showStickyBar = false;
    private buyBtnObserver!: IntersectionObserver;

    // Gallery
    activeImageIdx = 0;
    galleryImages: string[] = [];
    galleryDrag?: { pointerId: number; x: number; left: number; index: number };
    private galleryTrack?: HTMLElement;
    private gallerySettle?: ReturnType<typeof setTimeout>;

    // Variants
    selectedOptions: { [key: string]: string } = {};

    // Accordions
    accOpen: { [key: string]: boolean } = { desc: true };
    whyOpen: boolean[] = [];
    faqOpen: boolean[] = [];

    // Reviews
    reviews: any[] = [];
    reviewStats: any = null;
    reviewsLoading = false;
    reviewsUnavailable = false;
    demoReviews = false;
    showAllReviewPhotos = false;
    reviewOffset = 0;
    reviewLimit = 9;
    reviewSort = 'newest';
    hasMoreReviews = false;
    showReviewForm = false;
    reviewForm = { reviewerName: '', rating: 5, title: '', body: '' };
    reviewSubmitting = false;

    reviewAttachments: { file: File; preview: string }[] = [];
    reviewError = '';
    reviewNotice = '';

    get reviewPhotos(): string[] {
        return [...new Set(this.reviews.flatMap(review => this.photosForReview(review)))];
    }

    photosForReview(review: any): string[] {
        const images = review.reviewImages ?? (review.reviewImage ? [review.reviewImage] : []);
        return Array.isArray(images) ? images.filter((image): image is string => typeof image === 'string' && !!image.trim())
            .map(image => image.startsWith('/api/product/review-media/')
                ? new URL(image, urlConstant.ProductAPI.getReviews).href
                : image) : [];
    }

    selectReviewPhotos(event: Event) {
        const input = event.target as HTMLInputElement;
        const files = Array.from(input.files ?? []);
        input.value = '';
        this.reviewError = '';
        if (files.length + this.reviewAttachments.length > 5) {
            this.reviewError = 'You can attach up to 5 photos.';
            return;
        }
        if (files.some(file => !/^(image\/(jpeg|png|webp))$/.test(file.type) || file.size > 4 * 1024 * 1024)) {
            this.reviewError = 'Choose JPG, PNG or WebP photos up to 4 MB each.';
            return;
        }
        this.reviewAttachments.push(...files.map(file => ({ file, preview: URL.createObjectURL(file) })));
    }

    removeReviewPhoto(index: number) {
        const [attachment] = this.reviewAttachments.splice(index, 1);
        URL.revokeObjectURL(attachment.preview);
        this.reviewError = '';
    }

    closeReviewForm() {
        this.reviewAttachments.forEach(photo => URL.revokeObjectURL(photo.preview));
        this.reviewAttachments = [];
        this.reviewError = '';
        this.showReviewForm = false;
    }

    // Cart
    addQty = 1;
    addedToBag = false;
    cartPanelOpen = false;

    // Offer timer
    offerTimer = '';
    private timerInterval: any;

    // Promo Reel
    promoReelOpen = false;
    promoReelDismissed = false;

    // Size Guide
    sizeGuideOpen = false;

    // Variant validation
    showVariantError = false;
    get missingVariantName(): string {
        if (!this.product?.variants?.length) return '';
        for (const v of this.product.variants) {
            if (!this.selectedOptions[v.name]) return v.name;
        }
        return '';
    }

    private routeSub!: Subscription;
    private productRequest?: Subscription;
    private suggestionsRequest?: Subscription;
    private reviewsRequest?: Subscription;
    private paymentSettingsRequest?: Subscription;
    private deliveryRequest?: Subscription;
    codAvailable = false;
    deliveryPincode = '';
    deliveryFormOpen = false;
    deliveryChecking = false;
    deliveryMessage = '';
    deliveryStatus: 'accepted' | 'unavailable' | 'error' | null = null;

    constructor(
        private productService: ProductService,
        private route: ActivatedRoute,
        private router: Router,
        public sharedService: SharedService,
        public cartService: CartService,
        public qcService: QuickCheckoutService,
        private metaPixel: MetaPixelService,
        private sanitizer: DomSanitizer,
        private seo: SeoService,
        private favourites: FavouritesService,
        private http: HttpClient,
    ) {}

    get safeDescription(): SafeHtml {
        return this.sanitizer.bypassSecurityTrustHtml(this.product?.description || '');
    }

    ngOnInit(): void {
        this.routeSub = combineLatest([this.route.paramMap, this.route.queryParamMap]).subscribe(([params, query]) => {
            this.demoReviews = isDevMode() && ['127.0.0.1', 'localhost'].includes(window.location.hostname)
                && query.get('demoReviews') === '1';
            this.loadProduct(params.get('slug') ?? '');
        });
        this.paymentSettingsRequest = this.http.get<{ cod?: { isActive: boolean } }>(
            urlConstant.PaymentSettingsAPI.getPublic,
        ).subscribe({
            next: settings => { this.codAvailable = settings.cod?.isActive === true; },
            error: () => { this.codAvailable = false; },
        });
        this.startOfferTimer();
    }

    ngAfterViewInit(): void {
        this.buyBtnObserver = new IntersectionObserver(
            ([entry]) => { this.showStickyBar = !entry.isIntersecting; },
            { threshold: 0 }
        );
    }

    private setupBuyBtnObserver(): void {
        if (!this.buyBtnObserver) return;
        setTimeout(() => {
            if (this.buyBtnRef?.nativeElement) {
                this.buyBtnObserver.disconnect();
                this.buyBtnObserver.observe(this.buyBtnRef.nativeElement);
            }
        }, 100);
    }

    ngOnDestroy(): void {
        this.closeReviewForm();
        this.routeSub?.unsubscribe();
        this.productRequest?.unsubscribe();
        this.suggestionsRequest?.unsubscribe();
        this.reviewsRequest?.unsubscribe();
        this.paymentSettingsRequest?.unsubscribe();
        this.deliveryRequest?.unsubscribe();
        clearTimeout(this.gallerySettle);
        this.buyBtnObserver?.disconnect();
        clearInterval(this.timerInterval);
        document.body.style.overflow = '';
    }

    // ── Load product ──────────────────────────────────────────────────────────
    loadProduct(slug: string) {
        this.productRequest?.unsubscribe();
        this.suggestionsRequest?.unsubscribe();
        this.reviewsRequest?.unsubscribe();
        this.suggestedProducts = [];
        this.isLoading = true;
        this.notFound = false;
        this.product = null;
        this.reviews = [];
        this.reviewStats = null;
        this.reviewOffset = 0;
        this.hasMoreReviews = false;
        this.closeReviewForm();
        this.reviewNotice = '';
        this.reviewForm = { reviewerName: '', rating: 5, title: '', body: '' };
        this.showAllReviewPhotos = false;
        this.activeImageIdx = 0;
        this.galleryImages = [];
        this.galleryDrag = undefined;
        clearTimeout(this.gallerySettle);
        this.selectedOptions = {};
        this.accOpen = { desc: true };

        this.productRequest = this.productService.getProduct(encodeURIComponent(slug)).subscribe({
            next: (res: any) => {
                if (!res.data) { this.notFound = true; this.isLoading = false; return; }
                const d = res.data;
                d.price          = Number(d.price);
                d.salePrice      = d.salePrice == null ? null : Number(d.salePrice);
                d.images         = this.parseArr(d.images);
                d.variants       = this.parseArr(d.variants);
                d.benefits       = this.parseArr(d.benefits);
                d.whyLoveIt      = this.parseArr(d.whyLoveIt);
                d.keyIngredients = this.parseArr(d.keyIngredients);
                d.faqs           = this.parseArr(d.faqs);
                d.galleryMedia   = this.parseArr(d.galleryMedia);
                const variantPhotos = d.variants.flatMap((variant: any) =>
                    this.parseArr(variant.options).map(option => this.variantPhoto(option)).filter(Boolean));
                this.galleryImages = [...new Set<string>([...d.images, ...variantPhotos].filter(
                    (image: unknown): image is string => typeof image === 'string' && !!image.trim()
                ))];
                this.product = d;                this.isLoading = false;

                // Set page title + OG tags + JSON-LD schema
                this.seo.setProduct(d,
                    this.sharedService.siteConfig?.siteName || 'Store',
                    this.sharedService.siteConfig?.currency || '₹'
                );

                // Fire ViewContent pixel event
                this.metaPixel.viewContent({
                    contentId:   d.id,
                    contentName: d.name,
                    value:       parseFloat(d.salePrice || d.price) || 0,
                    currency:    this.sharedService.siteConfig?.currency || 'INR'
                });

                // Default select first option of each variant
                (d.variants || []).forEach((v: any) => {
                    if (v.options?.length) this.selectedOptions[v.name] = v.options[0].label;
                });
                if (!d.images.length) {
                    const firstVariantWithPhoto = d.variants.find((variant: any) => this.variantPhoto(variant.options?.[0]));
                    if (firstVariantWithPhoto) this.setActiveImage(this.galleryImages.indexOf(this.variantPhoto(firstVariantWithPhoto.options[0])));
                }

                this.whyOpen = new Array(d.whyLoveIt?.length || 0).fill(false);
                if (this.whyOpen.length) this.whyOpen[0] = true;
                this.faqOpen = new Array(d.faqs?.length || 0).fill(false);

                this.loadReviews();
                this.loadSuggestions(d.id, d.categoryId);
                this.setupBuyBtnObserver();
            },
            error: () => { this.notFound = true; this.isLoading = false; }
        });
    }

    get discountPercent(): number {
        const { price, salePrice } = this.product ?? {};
        return salePrice > 0 && salePrice < price ? Math.round((1 - salePrice / price) * 100) : 0;
    }

    get displayedPrice(): number {
        const { price, salePrice } = this.product ?? {};
        return salePrice > 0 && salePrice < price ? salePrice : price;
    }

    get isSaved(): boolean {
        return !!this.product && this.favourites.isFavourite(this.product.id);
    }

    toggleFavourite(): void {
        if (!this.product) return;
        const { id, name, slug, price, salePrice, images } = this.product;
        this.favourites.toggle({ id, name, slug, price, salePrice, images });
    }

    jumpToReviews(): void {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        document.getElementById('reviews')?.scrollIntoView({ behavior: reduced ? 'instant' : 'smooth' });
    }

    updateDeliveryPincode(value: string): void {
        this.deliveryPincode = value;
        this.deliveryRequest?.unsubscribe();
        this.deliveryChecking = false;
        this.deliveryMessage = '';
        this.deliveryStatus = null;
    }

    checkDelivery(): void {
        const pincode = this.deliveryPincode.trim();
        if (this.deliveryChecking) return;
        if (!/^\d{6}$/.test(pincode)) {
            this.deliveryStatus = 'error';
            this.deliveryMessage = 'Enter a valid 6-digit pincode.';
            return;
        }

        this.deliveryChecking = true;
        this.deliveryMessage = '';
        this.deliveryStatus = null;
        this.deliveryRequest = this.http.get<{ allowed: boolean; is_validate_pincode: boolean }>(
            urlConstant.AllowedPincodeAPI.check, { params: { pincode } },
        ).subscribe({
            next: result => {
                this.deliveryChecking = false;
                this.deliveryStatus = result.allowed ? 'accepted' : 'unavailable';
                this.deliveryMessage = result.allowed
                    ? (result.is_validate_pincode ? 'Delivery is available for ' : 'Pincode accepted for checkout: ') + pincode + '.'
                    : 'Delivery is currently unavailable for ' + pincode + '.';
            },
            error: () => {
                this.deliveryChecking = false;
                this.deliveryStatus = 'error';
                this.deliveryMessage = 'Could not check this pincode. Please try again.';
            },
        });
    }

    private loadSuggestions(productId: number, categoryId?: number): void {
        const limit = 6;
        const related = categoryId ? this.productService.getRelated(categoryId, productId, limit).pipe(
            map(result => result.data ?? []),
            catchError(() => of([])),
        ) : of([]);

        this.suggestionsRequest = related.pipe(
            switchMap(products => products.length >= limit ? of(products) : this.productService.getProducts({ limit: limit + 1 }).pipe(
                map(result => [...products, ...(result.data ?? [])]),
                catchError(() => of(products)),
            )),
            switchMap(products => {
                const unique = new Map<number, CatalogProduct>();
                for (const product of products) {
                    if (product.id !== productId && !unique.has(product.id)) {
                        unique.set(product.id, this.productService.toCatalogProduct(product));
                    }
                    if (unique.size === limit) break;
                }
                const cards = [...unique.values()];
                return this.productService.loadCardDetails(cards).pipe(ignoreElements(), endWith(cards));
            }),
        ).subscribe(cards => { this.suggestedProducts = cards; });
    }

    parseArr(val: any): any[] {
        if (!val) return [];
        if (Array.isArray(val)) return val;
        try { return JSON.parse(val); } catch { return []; }
    }

    // ── Gallery ───────────────────────────────────────────────────────────────
    setActiveImage(index: number) {
        if (index < 0 || index >= this.galleryImages.length) return;
        const behavior = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            && Math.abs(index - this.activeImageIdx) <= 1 ? 'smooth' : 'instant';
        this.updateActiveImage(index);
        this.scrollGalleryImage(index, behavior);
    }

    private updateActiveImage(index: number) {
        this.activeImageIdx = index;
        const track = this.thumbsTrack?.nativeElement;
        const button = track?.children[index] as HTMLElement | undefined;
        if (!track || !button) return;
        const bottom = button.offsetTop + button.offsetHeight;
        if (button.offsetTop < track.scrollTop) track.scrollTop = button.offsetTop;
        else if (bottom > track.scrollTop + track.clientHeight) track.scrollTop = bottom - track.clientHeight;
    }

    private scrollGalleryImage(index: number, behavior: ScrollBehavior): void {
        const slide = this.galleryTrack?.children[index] as HTMLElement | undefined;
        if (slide) this.galleryTrack?.scrollTo({ left: slide.offsetLeft, behavior });
    }

    onGalleryScroll(): void {
        clearTimeout(this.gallerySettle);
        if (this.galleryDrag) return;
        this.gallerySettle = setTimeout(() => {
            const track = this.galleryTrack;
            if (!track?.clientWidth) return;
            const index = Math.min(this.galleryImages.length - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth)));
            this.updateActiveImage(index);
        }, 110);
    }

    private stepGallery(direction: -1 | 1) {
        const count = this.galleryImages.length;
        if (count > 1) this.setActiveImage((this.activeImageIdx + direction + count) % count);
    }

    moveGallery(event: Event, direction: -1 | 1) {
        if (this.galleryImages.length < 2) return;
        event.preventDefault();
        this.stepGallery(direction);
    }

    // ── Mobile swipe ──────────────────────────────────────────────────────────
    startGalleryDrag(event: PointerEvent): void {
        const track = this.galleryTrack;
        if (!track || event.pointerType !== 'mouse' || event.button !== 0 || this.galleryImages.length < 2) return;
        this.galleryDrag = {
            pointerId: event.pointerId, x: event.clientX, left: track.scrollLeft,
            index: Math.round(track.scrollLeft / track.clientWidth),
        };
        track.setPointerCapture(event.pointerId);
    }

    moveGalleryDrag(event: PointerEvent): void {
        const drag = this.galleryDrag;
        if (!drag || drag.pointerId !== event.pointerId || !this.galleryTrack) return;
        this.galleryTrack.scrollLeft = drag.left + drag.x - event.clientX;
    }

    endGalleryDrag(event: PointerEvent): void {
        const drag = this.galleryDrag;
        const track = this.galleryTrack;
        if (!drag || drag.pointerId !== event.pointerId || !track?.clientWidth) return;
        this.galleryDrag = undefined;
        const delta = track.scrollLeft - drag.left;
        let index = Math.round(track.scrollLeft / track.clientWidth);
        if (index === drag.index && Math.abs(delta) > 35) index += Math.sign(delta);
        this.setActiveImage(Math.min(this.galleryImages.length - 1, Math.max(0, index)));
    }

    // ── Variants ──────────────────────────────────────────────────────────────
    selectVariant(variantName: string, opt: any) {
        this.selectedOptions[variantName] = opt.label;
        const photo = this.variantPhoto(opt);
        if (photo) this.setActiveImage(this.galleryImages.indexOf(photo));
    }

    variantPhoto(option: { image?: unknown; imageUrl?: unknown } | undefined): string {
        const image = option?.image || option?.imageUrl;
        return typeof image === 'string' ? image.trim() : '';
    }

    // ── Accordions ────────────────────────────────────────────────────────────
    toggleAcc(key: string) { this.accOpen[key] = !this.accOpen[key]; }
    toggleWhy(i: number)   { this.whyOpen[i] = !this.whyOpen[i]; }
    toggleFaq(i: number)   { this.faqOpen[i] = !this.faqOpen[i]; }

    // ── Cart ──────────────────────────────────────────────────────────────────
    addToBag() {
        if (!this.product) return;
        this.cartService.addItem(this.product, this.addQty, { ...this.selectedOptions });
        this.metaPixel.addToCart({
            contentId: this.product.id, contentName: this.product.name,
            value: Number(this.product.salePrice || this.product.price) * this.addQty, currency: 'INR',
        });
        this.addedToBag = true;
        setTimeout(() => { this.addedToBag = false; }, 2000);
    }

    addToBagAndOpenCart() {
        if (!this.product) return;
        this.addToBag();
        this.openCartPanel();
    }

    openCartPanel() {
        this.cartPanelOpen = true;
        document.body.style.overflow = 'hidden';
    }

    closeCartPanel() {
        this.cartPanelOpen = false;
        document.body.style.overflow = '';
    }

    buyNow() {
        if (!this.product) return;
        // Validate all variants are selected
        if (this.missingVariantName) {
            this.showVariantError = true;
            setTimeout(() => { this.showVariantError = false; }, 2500);
            // Scroll to variant selector
            const el = document.querySelector('.pdp-variants-block');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
        this.showVariantError = false;
        this.qcService.open(this.product, this.addQty, { ...this.selectedOptions });
    }

    goToCheckout() {
        this.closeCartPanel();
        this.router.navigate(['/checkout']);
    }

    @HostListener('document:keydown.escape')
    onEsc() {
        if (this.sizeGuideOpen) { this.closeSizeGuide(); return; }
        if (this.promoReelOpen) { this.closePromoReel(); return; }
        this.closeCartPanel();
    }

    decrementAddQty() { if (this.addQty > 1) this.addQty--; }
    incrementAddQty() { this.addQty++; }

    // ── Reviews ───────────────────────────────────────────────────────────────
    loadReviews(append = false) {
        if (!this.product?.id) return;
        if (this.demoReviews) {
            this.loadDemoReviews();
            return;
        }
        this.reviewsLoading = true;
        this.reviewsUnavailable = false;
        this.reviewsRequest?.unsubscribe();
        this.reviewsRequest = this.productService.getReviews(this.product.id, this.reviewLimit, this.reviewOffset, this.reviewSort).subscribe({
            next: (res: any) => {
                const newR = res.data || [];
                this.reviews = append ? [...this.reviews, ...newR] : newR;
                this.reviewStats = res.stats;
                this.reviewOffset += newR.length;
                this.hasMoreReviews = newR.length > 0 && this.reviews.length < (res.stats?.totalCount || 0);
                this.reviewsLoading = false;
            },
            error: () => { this.reviewsLoading = false; this.reviewsUnavailable = true; }
        });
    }

    private loadDemoReviews(): void {
        const examples = [
            'Sample review with a photo attached to preview the full card.',
            'Sample feedback about checking a product’s options before choosing.',
            'Sample feedback with a product photo and a shorter comment.',
        ];
        const ratings = [5, 5, 4, 5, 4, 5, 3, 5, 4];
        this.reviews = ratings.map((rating, index) => ({
            id: index + 1,
            reviewerName: 'Demo reviewer ' + (index + 1),
            rating,
            body: examples[index % examples.length],
            reviewImage: this.galleryImages[index] || null,
        }));
        if (this.reviewSort === 'highest') this.reviews.sort((a, b) => b.rating - a.rating);
        if (this.reviewSort === 'lowest') this.reviews.sort((a, b) => a.rating - b.rating);
        this.reviewStats = {
            totalCount: ratings.length,
            avgRating: ratings.reduce((total, rating) => total + rating, 0) / ratings.length,
            star5: 5, star4: 3, star3: 1, star2: 0, star1: 0,
        };
        this.reviewsLoading = false;
        this.reviewsUnavailable = false;
        this.hasMoreReviews = false;
    }

    loadMoreReviews() { this.loadReviews(true); }

    changeReviewSort(sort: string) {
        this.reviewSort = sort;
        this.showAllReviewPhotos = false;
        this.reviewOffset = 0;
        this.reviews = [];
        this.loadReviews();
    }

    submitReview() {
        if (this.demoReviews || this.reviewSubmitting) return;
        this.reviewError = '';
        this.reviewNotice = '';
        if (!this.reviewForm.reviewerName.trim() || !this.reviewForm.body.trim()) {
            this.reviewError = 'Enter your display name and review.';
            return;
        }
        const productId = this.product.id;
        const payload = new FormData();
        Object.entries(this.reviewForm).forEach(([key, value]) => payload.append(key, String(value)));
        this.reviewAttachments.forEach(photo => payload.append('photos', photo.file));
        this.reviewSubmitting = true;
        this.productService.addReview(productId, payload).subscribe({
            next: () => {
                this.reviewSubmitting = false;
                if (this.product?.id !== productId) return;
                this.closeReviewForm();
                this.reviewNotice = 'Thanks for sharing your review.';
                this.reviewForm = { reviewerName: '', rating: 5, title: '', body: '' };
                this.reviewOffset = 0;
                this.reviews = [];
                this.loadReviews();
            },
            error: err => {
                this.reviewSubmitting = false;
                if (this.product?.id === productId) {
                    this.reviewError = err?.error?.error || 'Could not submit your review. Please try again.';
                }
            }
        });
    }

    // ── Helpers ───────────────────────────────────────────────────────────────
    getStarArr(rating: number): string[] {
        const arr: string[] = [];
        for (let i = 1; i <= 5; i++) {
            if (rating >= i) arr.push('full');
            else if (rating >= i - 0.5) arr.push('half');
            else arr.push('empty');
        }
        return arr;
    }

    getDiscount(price: number, salePrice: number): number {
        return Math.round(((price - salePrice) / price) * 100);
    }

    getStarPercent(star: number): number {
        const total = this.reviewStats?.totalCount || 0;
        if (!total) return 0;
        return Math.round(((this.reviewStats?.[`star${star}`] || 0) / total) * 100);
    }

    formatDate(dateStr: string): string {
        if (!dateStr) return '';
        const d = new Date(dateStr);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    }

    // ── Reel play/pause on hover ──────────────────────────────────────────────
    playReel(i: number) {
        const v = document.getElementById('reel-' + i) as HTMLVideoElement;
        if (v) v.play().catch(() => {});
    }

    pauseReel(i: number) {
        const v = document.getElementById('reel-' + i) as HTMLVideoElement;
        if (v) v.pause();
    }

    // ── Promo Reel ────────────────────────────────────────────────────────────
    openPromoReel() {
        this.promoReelOpen = true;
        document.body.style.overflow = 'hidden';
        setTimeout(() => {
            const v = this.promoReelFull?.nativeElement;
            if (v) { v.currentTime = 0; v.play().catch(() => {}); }
        }, 100);
    }

    closePromoReel() {
        this.promoReelOpen = false;
        document.body.style.overflow = '';
        const v = this.promoReelFull?.nativeElement;
        if (v) v.pause();
    }

    dismissPromoReel(e: Event) {
        e.stopPropagation();
        this.promoReelDismissed = true;
    }

    // ── Size Guide ────────────────────────────────────────────────────────────
    openSizeGuide() {
        this.sizeGuideOpen = true;
        document.body.style.overflow = 'hidden';
    }

    closeSizeGuide() {
        this.sizeGuideOpen = false;
        document.body.style.overflow = '';
    }

    // ── Gallery ───────────────────────────────────────────────────────────────
    // ── Offer timer ───────────────────────────────────────────────────────────
    startOfferTimer() {
        // Fake countdown — 37 min from now
        let secs = 37 * 60 + 26;
        const tick = () => {
            if (secs <= 0) { this.offerTimer = ''; return; }
            const m = Math.floor(secs / 60);
            const s = secs % 60;
            this.offerTimer = `${m} min : ${String(s).padStart(2, '0')} sec`;
            secs--;
        };
        tick();
        this.timerInterval = setInterval(tick, 1000);
    }
}
