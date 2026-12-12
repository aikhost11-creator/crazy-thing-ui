import { Component } from '@angular/core';

@Component({
    selector: 'app-brand-history',
    standalone: false,
    templateUrl: './brand-history.component.html',
    styleUrl: './brand-history.component.scss',
})
export class BrandHistoryComponent {
    readonly aboutBreadcrumb = { label: 'Our Story', url: '/about-us' };
}
