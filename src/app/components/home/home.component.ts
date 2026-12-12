import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { EMPTY, Subscription, expand } from 'rxjs';
import { HomeBannerService } from '../../shared/services/home-banner.service';
import { CatalogProduct, ProductService } from '../../shared/services/product.service';
import { SharedService } from '../../shared/services/shared.service';

@Component({
    selector: 'app-home',
    standalone: false,
    templateUrl: './home.component.html',
    styleUrl: './home.component.scss'
})
export class HomeComponent implements OnInit, OnDestroy {
    @ViewChild('productTrack') set productTrack(ref: ElementRef<HTMLElement> | undefined) {
        this.track = ref?.nativeElement;
        if (this.track && this.canLoop) {
            requestAnimationFrame(() => this.scrollToPage(1, 'instant'));
        }
    }

    productsLoading = true;
    productsFailed = false;
    heroImage = 'assets/img/default/banner.jpeg';
    mobileHeroImage = '';
    products: CatalogProduct[] = [];
    slides: CatalogProduct[][] = [];
    canLoop = false;
    readonly highlights = [
        'Best Quality', 'Everyday Essentials', 'Cash on Delivery', 'Easy Shopping',
        'Comfort', 'Style', 'Value', 'Variety', 'Versatility', 'Convenience', 'Simplicity',
    ];
    readonly shoppingHighlights = [
        { icon: 'fa-compass', title: 'Explore the range', description: 'Browse the current catalog or search for something specific.' },
        { icon: 'fa-list-check', title: 'Check the details', description: 'See product images, descriptions, prices and available options before ordering.' },
        { icon: 'fa-box-open', title: 'Plan your order', description: 'Review shipping and returns before you check out.' },
        { icon: 'fa-circle-question', title: 'Get help', description: 'Find answers about ordering, payments and delivery, or contact us.' },
    ];
    readonly orderHelp = [
        { icon: 'fa-credit-card', title: 'Payment options', description: 'See the available payment methods when you check out.', link: '/faqs' },
        { icon: 'fa-box-open', title: 'Returns & refunds', description: 'Check eligibility and how to request a return or refund.', link: '/return-refund' },
        { icon: 'fa-truck', title: 'Shipping & delivery', description: 'Review delivery information before placing your order.', link: '/shipping-policy' },
        { icon: 'fa-headset', title: 'Customer support', description: 'Get help with a product, an order or a return.', link: '/contact-us' },
    ];
    readonly orderQuestions = [
        { question: 'How do I place an order?', answer: 'Open a product, choose any required options, and follow the checkout steps to confirm your order.' },
        { question: 'How can I check delivery and payment options?', answer: 'Enter your delivery details at checkout to check availability. Checkout shows the payment methods available for your order.' },
        { question: 'What if I need to return something?', answer: 'Check the return and refund policy for eligibility, timelines and how to request a return.', link: '/return-refund', label: 'Read the return policy' },
        { question: 'How can I get help with an order?', answer: 'Use the contact page to reach support. If you already placed an order, keep your order number handy.', link: '/contact-us', label: 'Contact us' },
    ];

    private track?: HTMLElement;
    private request?: Subscription;
    private detailRequests?: Subscription;
    private rotation?: ReturnType<typeof setInterval>;
    private settle?: ReturnType<typeof setTimeout>;
    private scrolling = false;

    constructor(
        private productService: ProductService,
        private homeBannerService: HomeBannerService,
        public sharedservice: SharedService,
    ) {}

    ngOnInit(): void {
        this.loadProducts();
        this.homeBannerService.getActiveBanners().subscribe({
            next: ({ data }) => {
                const images = (data ?? []).filter(banner => banner.type === 'image' && banner.url);
                const desktop = images.find(banner => !banner.forMobile);
                const mobile = images.find(banner => banner.forMobile);
                this.heroImage = desktop?.url || mobile?.url || this.heroImage;
                this.mobileHeroImage = desktop && mobile ? mobile.url : '';
            },
            error: () => { /* Keep the local banner if the feed is unavailable. */ },
        });
    }

    private loadProducts(): void {
        const products = new Map<number, CatalogProduct>();
        const limit = 20;
        const fetchPage = (offset: number) => this.productService.getProducts({ limit, offset });
        this.request = fetchPage(0).pipe(
            expand((result, pageIndex) => result.data?.length && (pageIndex + 1) * limit < result.totalCount
                ? fetchPage((pageIndex + 1) * limit) : EMPTY),
        ).subscribe({
            next: result => {
                for (const product of result.data ?? []) {
                    products.set(product.id, this.productService.toCatalogProduct(product));
                }
            },
            error: () => {
                this.productsFailed = true;
                this.prepareProducts([...products.values()]);
            },
            complete: () => this.prepareProducts([...products.values()]),
        });
    }

    private setProducts(products: CatalogProduct[]): void {
        this.products = products;
        const pages: CatalogProduct[][] = [];
        for (let index = 0; index < products.length; index += 2) {
            const pair = products.slice(index, index + 2);
            if (pair.length === 1 && products.length > 1) pair.push(products[0]);
            pages.push(pair);
        }
        this.canLoop = pages.length > 1;
        this.slides = this.canLoop ? [pages[pages.length - 1], ...pages, pages[0]] : pages;
        this.productsLoading = false;
        if (!this.canLoop || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        this.rotation = setInterval(() => {
            const track = this.track;
            if (this.scrolling || !track || document.hidden) return;
            if (track.matches(':hover, :focus-within')) return;
            const bounds = track.getBoundingClientRect();
            if (bounds.bottom > 0 && bounds.top < window.innerHeight) this.move(1);
        }, 4800);
    }

    private prepareProducts(products: CatalogProduct[]): void {
        this.detailRequests = this.productService.loadCardDetails(products)
            .subscribe({ complete: () => this.setProducts(products) });
    }

    isLoopCopy(index: number): boolean {
        return this.canLoop && (index === 0 || index === this.slides.length - 1);
    }

    move(direction: -1 | 1): void {
        if (!this.track || this.scrolling) return;
        this.scrollToPage(this.currentPage() + direction,
            window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
    }

    moveWithKeyboard(event: Event, direction: -1 | 1): void {
        if (!this.canLoop) return;
        event.preventDefault();
        this.move(direction);
    }

    onTrackScroll(): void {
        this.scrolling = true;
        clearTimeout(this.settle);
        this.settle = setTimeout(() => {
            const index = this.currentPage();
            const page = index === 0 ? this.slides.length - 2 : index >= this.slides.length - 1 ? 1 : index;
            if (Math.abs((this.track?.scrollLeft ?? 0) - page * this.pageStep()) > 1) {
                this.scrollToPage(page, 'instant');
            }
            this.scrolling = false;
        }, 140);
    }

    private currentPage(): number {
        const track = this.track;
        const step = this.pageStep();
        return track && step ? Math.round(track.scrollLeft / step) : 0;
    }

    private pageStep(): number {
        const first = this.track?.children[0] as HTMLElement | undefined;
        const second = this.track?.children[1] as HTMLElement | undefined;
        return first && second ? second.getBoundingClientRect().left - first.getBoundingClientRect().left : 0;
    }

    private scrollToPage(index: number, behavior: ScrollBehavior): void {
        this.track?.scrollTo({ left: index * this.pageStep(), behavior });
    }

    ngOnDestroy(): void {
        this.request?.unsubscribe();
        this.detailRequests?.unsubscribe();
        clearInterval(this.rotation);
        clearTimeout(this.settle);
    }
}
