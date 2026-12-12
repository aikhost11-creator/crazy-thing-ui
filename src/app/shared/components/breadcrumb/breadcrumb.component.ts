import { Component, Input } from '@angular/core';

@Component({
    selector: 'app-breadcrumb',
    standalone: false,
    template: `
        <nav class="site-breadcrumb" aria-label="Breadcrumb">
            <ol>
                <li><a routerLink="/"><i class="fa-solid fa-house" aria-hidden="true"></i> Home</a></li>
                <li class="crumb-chevron" aria-hidden="true">&rsaquo;</li>
                @if (parent) {
                    <li><a [routerLink]="parent.url">{{ parent.label }}</a></li>
                    <li class="crumb-chevron" aria-hidden="true">&rsaquo;</li>
                }
                <li aria-current="page">{{ current }}</li>
            </ol>
        </nav>
    `,
    styles: [`
        :host { display: block; margin-bottom: 16px; }
        ol {
            display: inline-flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin: 0;
            padding: 5px 10px;
            border: 1px solid #eadfcf;
            border-radius: 99px;
            background: #fffdf8;
            list-style: none;
            font-size: 12px;
            font-weight: 750;
        }
        a { display: inline-flex; align-items: center; gap: 6px; color: var(--brand-ink); text-decoration: none; }
        a:hover { text-decoration: underline; }
        i { font-size: 10px; }
        .crumb-chevron { color: #687c84; font-size: 17px; line-height: 1; }
        [aria-current] { padding: 3px 8px; border-radius: 99px; background: #e5f4fa; color: var(--primary-dark); overflow-wrap: anywhere; }
    `],
})
export class BreadcrumbComponent {
    @Input({ required: true }) current!: string;
    @Input() parent?: { label: string; url: string };
}
