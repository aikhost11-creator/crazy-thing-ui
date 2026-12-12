import { Component, ElementRef, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { SharedService } from '../../shared/services/shared.service';

@Component({
    selector: 'app-contact-us',
    standalone: false,
    templateUrl: './contact-us.component.html',
    styleUrl: './contact-us.component.scss',
})
export class ContactUsComponent {
    @ViewChild('confirmation') private confirmation?: ElementRef<HTMLElement>;

    readonly topics = ['Order update', 'Product question', 'Delivery', 'Return or refund', 'Something else'];
    details = { name: '', email: '', topic: '', order: '', message: '' };
    draft = '';
    copyStatus = '';

    constructor(private shared: SharedService) {}

    get emailDraftLink(): string | null {
        const recipient = String(this.shared.siteConfig?.email ?? '').trim();
        if (!/^[\w.+-]+@[a-z\d.-]+\.[a-z]{2,}$/i.test(recipient)) return null;
        return 'mailto:' + recipient + '?subject=' + encodeURIComponent('Crazy Things: ' + this.details.topic)
            + '&body=' + encodeURIComponent(this.draft);
    }

    prepareMessage(form: NgForm): void {
        form.form.markAllAsTouched();
        if (form.invalid) return;

        const { name, email, topic, order, message } = this.details;
        this.draft = [
            'Name: ' + name.trim(),
            'Reply email: ' + email.trim(),
            'Topic: ' + topic,
            ...(order.trim() ? ['Order number: ' + order.trim()] : []),
            '',
            message.trim(),
        ].join('\n');
        this.copyStatus = '';
        requestAnimationFrame(() => this.confirmation?.nativeElement.focus());
    }

    async copyMessage(): Promise<void> {
        try {
            await navigator.clipboard.writeText(this.draft);
            this.copyStatus = 'Message copied.';
        } catch {
            this.copyStatus = 'Select the message above to copy it.';
        }
    }
}
