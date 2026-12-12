import { Component } from '@angular/core';
import { SharedService } from '../../services/shared.service';

@Component({
    selector: 'app-footer',
    standalone: false,
    templateUrl: './footer.component.html',
    styleUrl: './footer.component.scss'
})
export class FooterComponent {
    readonly currentYear = new Date().getFullYear();
    readonly shopLinks = [
        { label: 'Home', url: '/' },
        { label: 'Shop all', url: '/shop' },
        { label: 'Our story', url: '/about-us' },
        { label: "Brand's history", url: '/brand-history' },
    ];
    readonly policyLinks = [
        { label: 'Shipping policy', url: '/shipping-policy' },
        { label: 'Return & refund', url: '/return-refund' },
        { label: 'Privacy policy', url: '/privacy-policy' },
        { label: 'Terms & conditions', url: '/terms-conditions' },
    ];
    readonly helpLinks = [
        { label: 'Shipping & delivery', caption: 'Check delivery information', url: '/shipping-policy', icon: 'fa-truck' },
        { label: 'Returns & refunds', caption: 'Review the return policy', url: '/return-refund', icon: 'fa-box-open' },
        { label: 'Payment questions', caption: 'Find answers in our FAQs', url: '/faqs', icon: 'fa-credit-card' },
        { label: 'Customer support', caption: 'Get help with your order', url: '/contact-us', icon: 'fa-headset' },
    ];
    readonly socialLinks = [
        { label: 'Instagram', field: 'instagramURL', icon: 'fa-instagram' },
        { label: 'Facebook', field: 'facebookURL', icon: 'fa-facebook-f' },
        { label: 'YouTube', field: 'youtubeURL', icon: 'fa-youtube' },
        { label: 'X', field: 'twitterURL', icon: 'fa-x-twitter' },
        { label: 'LinkedIn', field: 'linkedInURL', icon: 'fa-linkedin-in' },
    ];

    constructor(public sharedService: SharedService) {}

    scrollToTop(): void {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    }
}
