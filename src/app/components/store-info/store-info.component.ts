import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
    selector: 'app-store-info',
    standalone: false,
    template: `
        <main class="info-page">
            @if (route.snapshot.data['section'] === 'policies') {
                <app-breadcrumb current="All Policies"></app-breadcrumb>
            }
            <h1>{{ route.snapshot.data['title'] }}</h1>
            <ng-container [ngSwitch]="route.snapshot.data['section']">
                <ul *ngSwitchCase="'policies'" class="info-links">
                    <li><a routerLink="/shipping-policy">Shipping Policy</a></li>
                    <li><a routerLink="/return-refund">Return &amp; Refund</a></li>
                    <li><a routerLink="/privacy-policy">Privacy Policy</a></li>
                    <li><a routerLink="/terms-conditions">Terms &amp; Conditions</a></li>
                </ul>
            </ng-container>
        </main>
    `,
    styles: [`
        .info-page { max-width: var(--site-container-width); min-height: 42vh; margin: auto; padding: clamp(28px, 6vw, 72px) 18px; color: var(--brand-ink); }
        h1 { font-size: clamp(30px, 5vw, 52px); font-weight: 800; }
        p { max-width: 62ch; margin: 12px 0; }
        .info-links { list-style: none; padding: 0; margin: 18px 0 0; }
        .info-links a { display: block; padding: 12px 0; border-bottom: 1px solid #e7d9c4; color: var(--primary); font-weight: 700; }
    `],
})
export class StoreInfoComponent {
    constructor(public route: ActivatedRoute) {}
}
