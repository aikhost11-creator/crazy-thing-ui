import { Component, Input } from '@angular/core';
import { CatalogProduct } from '../../services/product.service';

@Component({
    selector: 'app-catalog-card',
    standalone: false,
    templateUrl: './catalog-card.component.html',
    styleUrl: './catalog-card.component.scss',
})
export class CatalogCardComponent {
    @Input({ required: true }) product!: CatalogProduct;
    @Input({ required: true }) currency!: string;
}
