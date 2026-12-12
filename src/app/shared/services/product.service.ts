import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { EMPTY, catchError, from, mergeMap, tap, timeout } from 'rxjs';
import { urlConstant } from '../constant/urlConst';

export interface CatalogProduct {
    id: number;
    slug: string;
    name: string;
    price: number;
    salePrice: number | null;
    images: string[];
    categoryName?: string;
    avgRating?: number;
    descriptionPreview?: string;
    highlights?: string[];
    optionLabels: string[];
}

@Injectable({ providedIn: 'root' })
export class ProductService {
    constructor(private http: HttpClient) {}

    getProducts(params: any) {
        const q = new URLSearchParams();
        Object.keys(params).forEach(k => { if (params[k] !== null && params[k] !== undefined && params[k] !== '') q.set(k, params[k]); });
        return this.http.get<any>(`${urlConstant.ProductAPI.getProducts}?${q.toString()}`);
    }

    getFeaturedProducts() {
        return this.http.get<any>(urlConstant.ProductAPI.getFeaturedProducts);
    }

    getProduct(slug: string) {
        return this.http.get<any>(urlConstant.ProductAPI.getProduct + slug);
    }

    getRelated(categoryId: number, excludeId: number, limit = 8) {
        return this.http.get<any>(`${urlConstant.ProductAPI.getRelated}?categoryId=${categoryId}&excludeId=${excludeId}&limit=${limit}`);
    }

    getReviews(productId: number, limit = 8, offset = 0, sort = 'newest') {
        return this.http.get<any>(`${urlConstant.ProductAPI.getReviews}${productId}?limit=${limit}&offset=${offset}&sort=${sort}`);
    }

    addReview(productId: number, data: any) {
        return this.http.post<any>(urlConstant.ProductAPI.addReview + productId, data);
    }
    toCatalogProduct(product: any): CatalogProduct {
        return {
            ...product,
            price: Number(product.price),
            salePrice: product.salePrice == null ? null : Number(product.salePrice),
            images: this.readArray(product.images)
                .filter((image): image is string => typeof image === 'string' && !!image.trim()),
            optionLabels: this.getOptionLabels(product.variants),
        };
    }

    loadCardDetails(products: CatalogProduct[]) {
        return from(products).pipe(
            mergeMap(product => this.getProduct(encodeURIComponent(product.slug)).pipe(
                timeout(3500),
                tap(({ data }) => {
                    product.descriptionPreview = this.toPlainText(data?.shortDescription) || this.toPlainText(data?.description);
                    if (!product.optionLabels.length) product.optionLabels = this.getOptionLabels(data?.variants);
                    product.highlights = this.readArray(data?.benefits)
                        .map(benefit => this.toPlainText(benefit))
                        .filter(Boolean)
                        .slice(0, 3);
                }),
                catchError(() => EMPTY),
            ), 3),
        );
    }

    private readArray(value: unknown): any[] {
        try {
            const items: unknown = typeof value === 'string' ? JSON.parse(value) : value;
            return Array.isArray(items) ? items : [];
        } catch {
            return [];
        }
    }

    private getOptionLabels(variants: unknown): string[] {
        const variant = this.readArray(variants).find(group => Array.isArray(group?.options) && group.options.length);
        if (!variant) return [];

        const options: string[] = variant.options
            .filter(option => typeof option?.label === 'string' && option.label.trim())
            .map(option => option.label.trim());
        const unique = [...new Set(options)];
        return unique.length > 4 ? [...unique.slice(0, 3), `+${unique.length - 3}`] : unique;
    }

    private toPlainText(value: unknown): string {
        if (typeof value !== 'string') return '';
        const template = document.createElement('template');
        template.innerHTML = value.replace(/<\/?(?:p|br|div|li|h[1-6])\b[^>]*>/gi, ' ');
        template.content.querySelectorAll('script, style').forEach(element => element.remove());
        return (template.content.textContent ?? '').replace(/\s+/g, ' ').trim();
    }

}
